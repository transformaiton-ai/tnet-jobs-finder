import http from 'node:http';
import {stageRelease,activateRelease} from './updater.mjs';
import {lookupPosting} from './posting.mjs';
import {docxXml} from './import.mjs';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {root,openStore,boards,boardKey,clean,stages,saveJob,moveJob,recordDocument,discover,evidence} from './model.mjs';
import {guides,localPlan,modelPlan,available} from './assistant.mjs';
import {engineReady,installEngine,openNative,artifacts,enginePath} from './native.mjs';
const base=path.dirname(fileURLToPath(import.meta.url)), web=path.join(base,'public');
const store=openStore(),secret=randomBytes(32).toString('hex');
const pending=new Set();
const version=JSON.parse(fs.readFileSync(path.join(base,'tnet.json'),'utf8')).version;
const handingOff=process.argv.includes('--update-handoff')&&typeof process.send==='function';
let writes=0,updating=false,retired=false;
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.css':'text/css','.png':'image/png','.webp':'image/webp','.ico':'image/x-icon','.woff2':'font/woff2','.pdf':'application/pdf','.docx':'application/vnd.openxmlformats-officedocument.wordprocessingml.document'};
let origin='',lastActive=Date.now();
const testMode=process.argv.includes('--no-open');
const instanceFile=path.join(root,'running.json');
function openWindow(address){
  if(process.platform==='win32'){
    const browser=[
      path.join(process.env['ProgramFiles(x86)']||'', 'Microsoft','Edge','Application','msedge.exe'),
      path.join(process.env.ProgramFiles||'', 'Microsoft','Edge','Application','msedge.exe'),
      path.join(process.env.ProgramFiles||'', 'Google','Chrome','Application','chrome.exe')
    ].find(p=>path.isAbsolute(p)&&fs.existsSync(p));
    if(browser){
      const window=spawn(browser,['--app='+address],{detached:true,stdio:'ignore'});
      window.on('error',()=>console.error('Could not start the desktop window.'));window.unref();return;
    }
  }
  const launcher=process.platform==='win32'?'rundll32.exe':process.platform==='darwin'?'open':'xdg-open';
  const args=process.platform==='win32'?['url.dll,FileProtocolHandler',address]:[address];
  const proc=spawn(launcher,args,{detached:true,stdio:'ignore',windowsHide:true});proc.on('error',()=>console.error('Could not open the default browser.'));proc.unref();
}
if(!testMode&&!handingOff&&fs.existsSync(instanceFile)){
  try{
    const prev=JSON.parse(fs.readFileSync(instanceFile,'utf8'));
    if(Number.isInteger(prev.port)&&/^[a-f0-9]{64}$/.test(prev.key)){
      const url='http://127.0.0.1:'+prev.port;
      const check=await fetch(url+'/api/ping',{headers:{cookie:'tnet_jobs_'+prev.port+'='+prev.key},redirect:'error',signal:AbortSignal.timeout(1000)});
      if(check.ok&&(await check.json()).id==='tnet-jobs-finder'){openWindow(url+'/#'+prev.key);store.close();process.exit(0);}
    }
  }catch{}
}

async function body(req){let total=0;const chunks=[];for await(const b of req){total+=b.length;if(total>12000000)throw Error('This input is too large.');chunks.push(b);}return JSON.parse(Buffer.concat(chunks).toString()||'{}');}
async function scan(space,query,place){
  const key=space+'scan';if(pending.has(key))throw Error('A search is already running.');
  pending.add(key);
  try{const found=await discover(space,store.read(space),query,place);store.change(space,s=>Object.assign(s,{results:found.results,query,place,failures:found.failures,lastScan:new Date().toISOString()}));return 'Found '+(found.matched??found.results.length)+' matching role(s)'+(found.matched>250?' (showing the newest 250)':'')+' across '+found.checked+' responding source(s).'+(found.failures.length?' '+found.failures.length+' source(s) unavailable.':'');}finally{pending.delete(key);}
}
async function applyPlan(space,plan){
  if(plan.type==='search')return await scan(space,clean(plan.query),clean(plan.place));
  return store.change(space,s=>{
    if(plan.type==='save'){const j=[...s.results,...s.jobs].find(j=>j.id===plan.id);if(!j)throw Error('I could not identify that result. Select the role and try again.');const old=s.jobs.some(x=>x.id===j.id);saveJob(s,j);return old?j.title+' is already in your pipeline.':'Saved '+j.title+' at '+j.company+'. My filing cabinet approves.';}
    if(plan.type==='move'){const j=moveJob(s,plan.id,plan.stage);return 'Moved '+j.title+' to '+j.stage+'.';}
    if(plan.type==='keywords'){
      const job=s.jobs.find(j=>j.id===plan.id);
      if(!job)throw Error('Save and select a role to create a keyword report.');
      if(!job.description)throw Error('Add the job description before checking keyword matches.');
      const facts=evidence(s.profile,job);
      if(!facts.matched.length&&!facts.missing.length)throw Error('Add skills to your Career profile first.');
      const body=job.title+' at '+job.company+'\n\nKeywords found in the posting\n'+(facts.matched.join(', ')||'None')+'\n\nProfile keywords not found in the posting\n'+(facts.missing.join(', ')||'None')+'\n\nThis is a literal text check. Use a fit report with ALO to assess requirements, transferable experience and gaps.\n\nPosting text\n'+job.description;
      const d=recordDocument(s,job.id,'Keyword report · '+job.company,body);return 'Saved “'+d.title+'” in Documents.';
    }
    if(plan.type==='document'){const d=recordDocument(s,plan.id,plan.title,plan.body);return 'Saved “'+d.title+'” in Documents.\n\n'+d.body;}
    return clean(plan.text,30000)||'Choose a role or tell me what you want to find.';
  });
}
const server=http.createServer(async(req,res)=>{
  const send=(status,data,type='application/json; charset=utf-8')=>{res.writeHead(status,{'Content-Type':type});res.end(type.startsWith('application/json')?JSON.stringify(data):data);};
  try{
    if(req.headers.host!==new URL(origin).host)return send(403,{error:'Open the app from its shortcut.'});
    const url=new URL(req.url,origin),p=url.pathname;
    res.setHeader('Cache-Control','no-store');res.setHeader('Referrer-Policy','no-referrer');res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Content-Security-Policy',"default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
    if(req.method==='POST'&&req.headers.origin!==origin)return send(403,{error:'Request origin did not match.'});
    if(p==='/session'&&req.method==='POST'){
      if((await body(req)).key!==secret)return send(403,{error:'Open the app from the desktop shortcut.'});
      res.setHeader('Set-Cookie','tnet_jobs_'+server.address().port+'='+secret+'; HttpOnly; SameSite=Strict; Path=/');return send(200,{ok:true});
    }
    if(!p.startsWith('/api/')){
      const f=p==='/'?'index.html':decodeURIComponent(p.slice(1));
      if(!/^(?:index\.html|app\.js|resume\.js|icons\.js|style\.css|assets\/[\w.-]+)$/.test(f)||req.method!=='GET')return send(404,{error:'Not found'});
      const full=path.join(web,f);if(!fs.existsSync(full))return send(404,{error:'Not found'});
      return send(200,fs.readFileSync(full),mime[path.extname(f)]||'application/octet-stream');
    }
    if(!(req.headers.cookie||'').split('; ').includes('tnet_jobs_'+server.address().port+'='+secret))return send(401,{error:'Reopen the desktop shortcut to connect.'});
    lastActive=Date.now();
    if(p==='/api/ping')return send(200,{id:'tnet-jobs-finder',version});
    const space=url.searchParams.get('space')||'live';const state=store.read(space);
    if(req.method==='GET'){
      if(p==='/api/state')return send(200,{...state,version,boards:[...boards,...state.customBoards],stages,guides:Object.keys(guides),providers:available(),engine:engineReady(space),artifacts:artifacts(space)});
      if(p==='/api/artifact'){const f=artifacts(space).find(a=>a.key===url.searchParams.get('key'));if(!f)throw Error('File unavailable.');res.setHeader('Content-Disposition',"attachment; filename*=UTF-8''"+encodeURIComponent(f.name));return send(200,fs.readFileSync(path.join(enginePath(space),f.key)),mime[path.extname(f.name)]||'text/plain; charset=utf-8');}
      return send(404,{error:'Unknown endpoint.'});
    }
    if(req.method!=='POST')return send(405,{error:'Use POST.'});
    if(retired||updating)return send(409,{error:'Jobs Finder is switching versions. Wait for the update to finish.'});
    if(p==='/api/update'){
      if(writes||pending.size)return send(409,{error:'Finish the current search or AI request, then update.'});
      updating=true;
      try{
        const install=process.env.TNET_JOBS_INSTALL;
        const staged=await stageRelease({install,version});
        if(!staged.updated)return send(200,{result:staged});
        const result=await activateRelease(install,staged);
        retired=true;
        res.once('finish',()=>setTimeout(()=>{server.close();store.close();process.exit(0);},3000).unref());
        return send(200,{result});
      }finally{updating=false;}
    }
    writes++;res.once('close',()=>{writes--;});
    const a=await body(req);let result='Saved';
    if(p==='/api/profile')store.change(space,s=>{s.profile=Object.fromEntries(Object.keys(s.profile).map(k=>[k,clean(a[k],k==='resume'?100000:k==='skills'?4000:240)]));});
    else if(p==='/api/sources')store.change(space,s=>{
      const custom=Array.isArray(a.custom)?a.custom:[];if(custom.length>100)throw Error('Use up to 100 custom boards.');
      for(const b of custom)if(!['Ashby','Lever','Greenhouse'].includes(b.provider)||!/^[-\w.]{1,90}$/.test(b.slug)||!clean(b.name))throw Error('Enter a valid board name and slug.');
      s.customBoards=[...new Map(custom.filter(b=>!boards.some(x=>boardKey(x)===boardKey(b))).map(b=>[boardKey(b),{provider:b.provider,slug:b.slug,name:clean(b.name,100)}])).values()];
      s.selectedBoards=[...boards,...s.customBoards].map(boardKey).filter(k=>a.selected?.includes(k));});
    else if(p==='/api/import')result=docxXml(Buffer.from(String(a.data||''),'base64'));
    else if(p==='/api/search')result=await scan(space,clean(a.query),clean(a.place));
    else if(p==='/api/lookup')result=await lookupPosting(a.url,state.customBoards);
    else if(p==='/api/capture')result=store.change(space,s=>saveJob(s,a)).id;
    else if(p==='/api/keywords')result=await applyPlan(space,{type:'keywords',id:a.id});
    else if(p==='/api/save')result=await applyPlan(space,{type:'save',id:a.id});
    else if(p==='/api/job')store.change(space,s=>{const j=moveJob(s,a.id,a.stage);if(a.followup&&!/^\d{4}-\d{2}-\d{2}$/.test(a.followup))throw Error('Choose a valid follow-up date.');j.notes=clean(a.notes,15000);j.followup=clean(a.followup,10);if(a.description!==undefined)j.description=clean(a.description,30000);});
    else if(p==='/api/chat'){
      const key=space+'chat';if(pending.has(key))throw Error('ALO is finishing your previous message.');pending.add(key);
      try{const msg=clean(a.message,8000);if(!msg)throw Error('Type a question for ALO.');const guide=Object.hasOwn(guides,a.guide)?a.guide:'';
        if(guide&&!state.jobs.some(j=>j.id===a.id))throw Error('Save a role before creating a document.');
        const urlRequest=msg.match(/^(?:save\s+)?(https?:\/\/\S+)$/i);
        if(urlRequest){
          const job=await lookupPosting(urlRequest[1],state.customBoards);
          store.change(space,s=>saveJob(s,job));
          result='Saved '+job.title+' at '+job.company+' from the employer posting.';
        }else{
        const plan=a.provider==='codex'?await modelPlan(msg,state,a.id,guide):localPlan(msg,state,a.id);
        result=await applyPlan(space,plan);
        }
        store.change(space,s=>{s.history=[...s.history,{who:'You',text:msg},{who:'ALO',text:result}].slice(-60);});
      }finally{pending.delete(key);}
    }
    else if(p==='/api/native'){await openNative(space,a.provider,clean(a.message,8000)||'Guide me through my job search.',state,a.id);if(a.provider!=='login')store.change(space,s=>{s.history=[...s.history,{who:'You',text:clean(a.message,8000)||'Guide me through my job search.'}].slice(-60);});result='Opened the official client. Return here to see saved changes.';}
    else if(p==='/api/engine'){await installEngine(space);result='Career-Ops is ready. Open your AI client below.';}
    else return send(404,{error:'Unknown endpoint.'});
    send(200,{result});
  }catch(e){send(400,{error:clean(e.message,1500)});}
});
server.listen(0,'127.0.0.1',()=>{
  origin='http://127.0.0.1:'+server.address().port;const address=origin+'/#'+secret;
  function register(){
    const tmp=instanceFile+'.'+process.pid;
    fs.writeFileSync(tmp,JSON.stringify({port:server.address().port,key:secret,pid:process.pid}),{mode:0o600});fs.renameSync(tmp,instanceFile);
    setInterval(()=>{if(!writes&&!updating&&!pending.size&&Date.now()-lastActive>20*60*1000)server.close(()=>{store.close();process.exit(0);});},60000).unref();
  }
  if(handingOff){
    let active=false;
    process.once('disconnect',()=>{if(!active)process.exit(1);});
    process.once('message',msg=>{if(msg?.event==='activate'){register();active=true;process.send({event:'active'});}});
    process.send({event:'ready',url:address});
  }else if(testMode)console.log(address);
  else {register();openWindow(address);}
});
