import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
import {fork} from 'node:child_process';

const repository='transformaiton-ai/tnet-jobs-finder';
const product='tnet-jobs-finder';
const validVersion=/^(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})$/;
export function compareVersions(a,b){
  if(!validVersion.test(a)||!validVersion.test(b))throw Error('The release version is invalid.');
  const left=a.split('.').map(Number),right=b.split('.').map(Number);
  return left[0]-right[0]||left[1]-right[1]||left[2]-right[2];
}
async function get(url,request){
  const res=await request(url,{headers:{'User-Agent':'TNet-Jobs-Finder-Updater','Accept':'*/*'},redirect:'error',signal:AbortSignal.timeout(40000)});
  if(!res.ok)throw Error('GitHub returned HTTP '+res.status+'. Try again when GitHub is available.');
  return res;
}
const allowedPath=p=>typeof p==='string'&&/^[\w.-]+(?:\/[\w.-]+)*$/.test(p)&&p.split('/').every(s=>s!=='.'&&s!=='..'&&!s.startsWith('.')&&!s.endsWith('.')&&!/^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(s));
export async function stageRelease({install,version,request=fetch}){
  const head=await (await get('https://api.github.com/repos/'+repository+'/commits/main',request)).json();
  if(!/^[a-f0-9]{40}$/.test(head.sha))throw Error('GitHub did not return a valid commit.');
  const base='https://raw.githubusercontent.com/'+repository+'/'+head.sha+'/';
  const release=await (await get(base+'release.json',request)).json();
  if(release.id!==product||release.format!==1)throw Error('Unexpected release manifest.');
  if(compareVersions(release.version,version)<=0)return {updated:false,version};
  if(!install)throw Error('Reopen Jobs Finder from its installed desktop shortcut to apply this release.');
  const files=release.files;
  if(!Array.isArray(files)||files.length<3||files.length>500)throw Error('Release file list is invalid.');
  const paths=new Set();let total=0;
  for(const f of files){
    if(!allowedPath(f.path)||paths.has(f.path.toLowerCase())||!Number.isSafeInteger(f.bytes)||f.bytes<0||f.bytes>25e6||!/^[a-f0-9]{64}$/.test(f.sha256))throw Error('Invalid release file entry.');
    paths.add(f.path.toLowerCase());total+=f.bytes;
  }
  if(total>80e6||!['server.mjs','tnet.json','public/index.html'].every(p=>paths.has(p)))throw Error('The release is incomplete.');
  const releases=path.join(install,'releases');
  await fs.mkdir(releases,{recursive:true});
  const dir=await fs.mkdtemp(path.join(releases,'v'+release.version+'-'+head.sha+'-'));
  let index=0,failed;
  async function download(){while(!failed&&index<files.length){const f=files[index++];try{
    const response=await get(base+f.path,request);
    const chunks=[];let size=0;
    for await(const chunk of response.body){size+=chunk.length;if(size>f.bytes)throw Error('Unexpected file size for '+f.path);chunks.push(chunk);}
    const bytes=Buffer.concat(chunks);
    if(size!==f.bytes||createHash('sha256').update(bytes).digest('hex')!==f.sha256)throw Error('File verification failed for '+f.path);
    const dest=path.join(dir,...f.path.split('/'));
    await fs.mkdir(path.dirname(dest),{recursive:true});await fs.writeFile(dest,bytes,{flag:'wx'});
  }catch(e){failed=e;}}}
  try{
    await Promise.all(Array.from({length:Math.min(5,files.length)},download));
    if(failed)throw failed;
    const meta=JSON.parse(await fs.readFile(path.join(dir,'tnet.json'),'utf8'));
    if(meta.id!==product||meta.version!==release.version)throw Error('The downloaded app and release manifest disagree.');
    return {updated:true,version:release.version,dir};
  }catch(e){await fs.rm(dir,{force:true,recursive:true});throw e;}
}
export async function activateRelease(install,staged){
  const child=fork(path.join(staged.dir,'server.mjs'),['--update-handoff'],{
    cwd:staged.dir,env:{...process.env,TNET_JOBS_INSTALL:install},execArgv:[],windowsHide:true,detached:true,stdio:['ignore','ignore','ignore','ipc']
  });
  const pointer=path.join(install,'active-release.json'),tmp=pointer+'.'+randomUUID();
  let committed=false,previous;
  try{
    const wait=event=>new Promise((resolve,reject)=>{
      const finish=(e,msg)=>{clearTimeout(timer);child.off('message',receive);child.off('exit',closed);child.off('error',error);e?reject(e):resolve(msg);};
      const receive=msg=>{if(msg?.event===event)finish(null,msg);};
      const closed=()=>finish(Error('The updated app exited during startup.'));
      const error=e=>finish(e);
      const timer=setTimeout(()=>finish(Error('The updated app did not start in time.')),18000);
      child.on('message',receive);child.once('exit',closed);child.once('error',error);
    });
    const ready=await wait('ready');
    const address=new URL(ready.url);
    if(address.protocol!=='http:'||address.hostname!=='127.0.0.1'||!/^#[a-f0-9]{64}$/.test(address.hash))throw Error('The updated app returned an invalid local address.');
    const pong=await fetch(address.origin+'/api/ping',{headers:{Cookie:'tnet_jobs_'+address.port+'='+address.hash.slice(1)},redirect:'error',signal:AbortSignal.timeout(4000)});
    const info=await pong.json();
    if(!pong.ok||info.id!==product||info.version!==staged.version)throw Error('The new version failed its startup check.');
    previous=await fs.readFile(pointer).catch(e=>{if(e.code==='ENOENT')return null;throw e;});
    await fs.writeFile(tmp,JSON.stringify({folder:path.basename(staged.dir),version:staged.version}),{flag:'wx'});
    await fs.rename(tmp,pointer);committed=true;
    const confirmation=wait('active');child.send({event:'activate'});await confirmation;
    if(child.connected)child.disconnect();child.unref();
    return {updated:true,version:staged.version,url:address.href};
  }catch(e){
    child.kill();
    if(committed){if(previous){await fs.writeFile(tmp,previous);await fs.rename(tmp,pointer);}else await fs.rm(pointer,{force:true});}
    await fs.rm(tmp,{force:true});throw e;
  }
}
