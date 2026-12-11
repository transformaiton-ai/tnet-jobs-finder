import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {stageRelease,compareVersions} from '../updater.mjs';

const sha='f'.repeat(40);
function fixture(version='1.1.0'){
  const contents={'server.mjs':'export {};','tnet.json':JSON.stringify({id:'tnet-jobs-finder',version}),'public/index.html':'<title>Jobs Finder</title>'};
  const files=Object.entries(contents).map(([path,data])=>({path,bytes:Buffer.byteLength(data),sha256:createHash('sha256').update(data).digest('hex')}));
  const manifest={id:'tnet-jobs-finder',format:1,version,files};
  const request=async url=>{
    if(url==='https://api.github.com/repos/transformaiton-ai/tnet-jobs-finder/commits/main')return Response.json({sha});
    const prefix='https://raw.githubusercontent.com/transformaiton-ai/tnet-jobs-finder/'+sha+'/';
    assert.ok(url.startsWith(prefix));const file=url.slice(prefix.length);
    return file==='release.json'?Response.json(manifest):new Response(contents[file]);
  };
  return {contents,manifest,request};
}
test('version numbers compare numerically and current or older versions need no downloads',async()=>{
  assert.ok(compareVersions('1.10.0','1.2.0')>0);
  for(const version of ['1.0.0','0.9.0']){
    const result=await stageRelease({version:'1.0.0',request:fixture(version).request});
    assert.deepEqual(result,{updated:false,version:'1.0.0'});
  }
});
test('update downloads one pinned commit and verifies every file before activation',async()=>{
 const install=await fs.mkdtemp(path.join(os.tmpdir(),'tnet-update-'));
 try{
  const {request}=fixture();
  const result=await stageRelease({install,version:'1.0.0',request});
  assert.equal(result.version,'1.1.0');assert.equal(await fs.readFile(path.join(result.dir,'public','index.html'),'utf8'),'<title>Jobs Finder</title>');
  await assert.rejects(fs.stat(path.join(install,'active-release.json')),{code:'ENOENT'});
 }finally{await fs.rm(install,{recursive:true,force:true});}
});
test('an incomplete or corrupt download leaves the active program and user data intact',async()=>{
 const install=await fs.mkdtemp(path.join(os.tmpdir(),'tnet-corrupt-'));const f=fixture();
 try{
  await fs.writeFile(path.join(install,'active-release.json'),'old version');
  await fs.writeFile(path.join(install,'user-notes'),'existing data');
  f.contents['server.mjs']='unexpected bytes';
  await assert.rejects(stageRelease({install,version:'1.0.0',request:f.request}),/verification|size/);
  assert.equal(await fs.readFile(path.join(install,'active-release.json'),'utf8'),'old version');
  assert.equal(await fs.readFile(path.join(install,'user-notes'),'utf8'),'existing data');
  assert.deepEqual(await fs.readdir(path.join(install,'releases')),[]);
 }finally{await fs.rm(install,{recursive:true,force:true});}
});
