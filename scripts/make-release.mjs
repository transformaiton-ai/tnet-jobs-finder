import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
const meta=JSON.parse(fs.readFileSync(path.join(root,'tnet.json'),'utf8'));
const pkg=JSON.parse(fs.readFileSync(path.join(root,'package.json'),'utf8'));
if(meta.version!==pkg.version)throw Error('tnet.json and package.json must have the same version.');
const files=[];
function add(rel){
  const file=path.join(root,rel);
  if(fs.statSync(file).isDirectory()){for(const name of fs.readdirSync(file).sort())add(rel+'/'+name);return;}
  const bytes=fs.readFileSync(file);files.push({path:rel,bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')});
}
for(const f of ['action.schema.json','assistant.mjs','boards.json','bridge.mjs','import.mjs','model.mjs','native.mjs','package.json','posting.mjs','public','scripts/native.ps1','server.mjs','tnet.json','updater.mjs','workflows','THIRD-PARTY.md'])add(f);
const json=JSON.stringify({id:meta.id,version:meta.version,format:1,files},null,2)+'\n';
const target=path.join(root,'release.json');
if(process.argv.includes('--check')){if(fs.readFileSync(target,'utf8')!==json)throw Error('Run node scripts/make-release.mjs before publishing.');}else fs.writeFileSync(target,json);
