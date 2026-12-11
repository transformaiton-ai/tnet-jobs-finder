// Stable entry point used by desktop shortcuts across updates.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const install=path.dirname(fileURLToPath(import.meta.url));
const pointer=path.join(install,'active-release.json');
let program=path.join(install,'server.mjs');
if(fs.existsSync(pointer)){
  const active=JSON.parse(fs.readFileSync(pointer,'utf8'));
  if(!/^v\d+\.\d+\.\d+-[a-f0-9]{40}-[A-Za-z0-9]+$/.test(active.folder))throw Error('Invalid Jobs Finder release pointer.');
  const selected=path.join(install,'releases',active.folder);
  const versions=[install,selected].map(p=>JSON.parse(fs.readFileSync(path.join(p,'tnet.json'),'utf8')).version.split('.').map(Number));
  const difference=versions[0].findIndex((v,i)=>v!==versions[1][i]);
  if(difference===-1||versions[1][difference]>versions[0][difference])program=path.join(selected,'server.mjs');
}
process.env.TNET_JOBS_INSTALL=install;
await import(pathToFileURL(program).href);
