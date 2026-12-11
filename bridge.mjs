import fs from 'node:fs';
import {openStore,saveJob,moveJob,recordDocument,discover,stages} from './model.mjs';
const [command='help',...args]=process.argv.slice(2);
const store=openStore(),space=process.env.TNET_SPACE||'live';
try{
  if(command==='help')console.log('TNet Jobs Finder commands: list | results | profile | search "keywords" "location" | save RESULT_ID | capture JSON_FILE | move JOB_ID STAGE | document JOB_ID "Title" MARKDOWN_FILE | reply MARKDOWN_FILE (copy your answer back to ALO chat). Stages: '+stages.join(', ')+'. Save, capture and move change the visible board. Only act on the user’s request.');
  else if(['profile','list','results'].includes(command))console.log(JSON.stringify(store.read(space)[{profile:'profile',list:'jobs',results:'results'}[command]],null,2));
  else if(command==='search'){
    const [query='',place='']=args;const found=await discover(space,store.read(space),query,place);
    store.change(space,s=>Object.assign(s,{query,place,results:found.results,failures:found.failures,lastScan:new Date().toISOString()}));
    console.log(JSON.stringify({results:found.results.map(({id,title,company,location})=>({id,title,company,location})),failures:found.failures}));
  }else console.log(JSON.stringify(store.change(space,s=>{
    if(command==='reply'){const text=fs.readFileSync(args[0],'utf8').trim().slice(0,30000);if(!text)throw Error('No reply text');s.history=[...s.history,{who:'ALO',text}].slice(-60);return {saved:true};}
    if(command==='capture')return saveJob(s,JSON.parse(fs.readFileSync(args[0],'utf8')));
    if(command==='save'){const j=s.results.find(j=>j.id===args[0]);if(!j)throw Error('Unknown result');return saveJob(s,j);}
    if(command==='move')return moveJob(s,args[0],args[1]);
    if(command==='document')return recordDocument(s,args[0],args[1],fs.readFileSync(args[2],'utf8'));
    throw Error('Unknown command. Run help.');
  })));
}catch(e){console.error(e.message);process.exitCode=1;}finally{store.close();}
