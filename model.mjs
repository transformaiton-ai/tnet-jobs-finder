import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { createHash, randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';

export const boards = JSON.parse(fs.readFileSync(new URL('./boards.json', import.meta.url)));
export const stages = ['Saved','Applied','Interview','Offer','Closed'];
export const root = process.env.TNET_JOBS_DATA || path.join(os.homedir(), '.transformaiton', 'data', 'tnet-jobs-finder');
export const clean = (v, max = 240) => String(v ?? '').trim().slice(0,max);
export const urlOf = value => {
  if (!value) return '';
  let u;
  try { u = new URL(value); } catch { throw Error('Enter a full http or https posting link.'); }
  if (!['https:','http:'].includes(u.protocol) || u.username || u.password) throw Error('Enter a public posting link.');
  u.hash = '';
  for (const k of [...u.searchParams.keys()]) if (/^utm_|^gh_src$|^ref$/i.test(k)) u.searchParams.delete(k);
  return u.href;
};
export const plain = value => String(value || '').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/<\/(?:p|li|div)>|<br\s*\/?>/gi,'\n').replace(/<[^>]+>/g,' ').replace(/&nbsp;/g,' ').replace(/&amp;/g,'&').replace(/&#39;|&apos;/g,"'").replace(/&quot;/g,'"').replace(/[ \t]+/g,' ').trim();
export function normalize(job) {
  const title=clean(job.title), company=clean(job.company);
  if (!title || !company) throw Error('Enter both a job title and company.');
  const url=urlOf(job.url), location=clean(job.location);
  const key=url || [company,title,location].join('|').toLowerCase();
  return {id:createHash('sha256').update(key).digest('hex').slice(0,24),title,company,location,url,
    description:clean(job.description,30000),source:clean(job.source || 'Manual',80),salary:clean(job.salary),date:clean(job.date,35)};
}
export const examples=[
  ['QA Automation Lead','Northstar Labs','Remote · United States','Playwright, Selenium and API testing. Lead an automation team and build reliable CI pipelines.','$150k–$180k'],
  ['Senior QA Engineer','Orbit Systems','Remote · United States','Design API testing and Playwright regression suites. Collaborate with product engineering.','$135k–$165k'],
  ['Software Engineer in Test','Daylight Studio','Irvine, CA · Hybrid','Develop Cypress and TypeScript tests for web applications. Experience with SQL and CI.','$140k–$172k'],
  ['Product Designer','Fieldwork','Remote · United States','Own product design, user research and prototyping in Figma.','$128k–$154k'],
  ['Customer Success Manager','Orbit Systems','Austin, TX','Lead onboarding and account management.','$80k–$105k'],
].map(([title,company,location,description,salary])=>normalize({title,company,location,description,salary,source:'Sample'}));
const defaults = ['Anthropic','OpenAI','Vercel','Twilio','Airtable','Spotify','Plaid','Linear'];
export const boardKey = b => b.provider+':'+b.slug;
export function initial(space) {
  const demo=space==='sample';
  return {profile:{name:demo?'Alex Morgan':'',role:demo?'QA Automation':'',location:demo?'Remote':'',skills:demo?'Playwright, Selenium, API testing, SQL':'',resume:demo?'QA engineer with experience building Playwright and Selenium test suites, API testing and SQL validation.':''},
    selectedBoards:boards.filter(b=>defaults.includes(b.name)).map(boardKey),customBoards:[],results:demo?examples:[],query:'',place:'',lastScan:'',failures:[],jobs:[],docs:[],history:[]};
}
export function openStore(folder=root){
  fs.mkdirSync(folder,{recursive:true,mode:0o700});
  const db=new DatabaseSync(path.join(folder,'workspace.sqlite'));
  db.exec('PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS spaces (name TEXT PRIMARY KEY, body TEXT NOT NULL)');
  const read=name=>{if(!['live','sample'].includes(name)) throw Error('Unknown workspace.');const row=db.prepare('SELECT body FROM spaces WHERE name=?').get(name);return row?JSON.parse(row.body):initial(name);};
  const change=(name,fn)=>{db.exec('BEGIN IMMEDIATE');try{const state=read(name);const result=fn(state);db.prepare('INSERT INTO spaces VALUES(?,?) ON CONFLICT(name) DO UPDATE SET body=excluded.body').run(name,JSON.stringify(state));db.exec('COMMIT');return result;}catch(e){db.exec('ROLLBACK');throw e;}};
  return {read,change,close:()=>db.close()};
}
export function saveJob(state,job){
  const data=normalize(job);const existing=state.jobs.find(j=>j.id===data.id);
  if(existing) return existing;
  const entry={...data,stage:'Saved',notes:'',followup:'',savedAt:new Date().toISOString()};
  state.jobs.unshift(entry);return entry;
}
export function moveJob(state,id,stage){
  const job=state.jobs.find(j=>j.id===id);
  if(!job)throw Error('Save this role before changing its stage.');
  if(!stages.includes(stage))throw Error('Choose a stage from the pipeline.');
  job.stage=stage;return job;
}
export function recordDocument(state,jobId,title,body){
  if(!state.jobs.some(j=>j.id===jobId))throw Error('Choose a saved role for the document.');
  if(!clean(body))throw Error('The document is empty.');
  const doc={id:randomUUID(),jobId,title:clean(title,120)||'Application notes',body:clean(body,60000),date:new Date().toISOString()};
  state.docs.unshift(doc);return doc;
}
export function evidence(profile,job){
  const skills=[...new Set(profile.skills.split(/[,;\n]/).map(s=>s.trim()).filter(Boolean))];
  const jd=(job.title+' '+job.description).toLowerCase();
  return {matched:skills.filter(s=>jd.includes(s.toLowerCase())),missing:skills.filter(s=>!jd.includes(s.toLowerCase()))};
}
export function matchJobs(jobs,query,location) {
  const terms=query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  const locations=location.toLowerCase().split(/\s*,\s*/).filter(Boolean);
  return jobs.filter(j=>terms.every(t=>(j.title+' '+j.company+' '+j.description).toLowerCase().includes(t))&&(!locations.length||locations.some(l=>j.location.toLowerCase().includes(l))));
}
export async function scanBoard(board, request=fetch) {
  const slug=encodeURIComponent(board.slug);
  const urls={Greenhouse:'https://boards-api.greenhouse.io/v1/boards/'+slug+'/jobs?content=true',Ashby:'https://api.ashbyhq.com/posting-api/job-board/'+slug+'?includeCompensation=true',Lever:'https://api.lever.co/v0/postings/'+slug+'?mode=json'};
  const res=await request(urls[board.provider],{signal:AbortSignal.timeout(18000),headers:{Accept:'application/json'}});
  if(!res.ok)throw Error('HTTP '+res.status);
  const data=await res.json(),rows=Array.isArray(data)?data:data.jobs;
  if(!Array.isArray(rows))throw Error('Unexpected board response');
  return rows.filter(j=>j.isListed!==false).map(j=>normalize({title:j.title||j.text,company:board.name,
    location:[j.location?.name || (typeof j.location==='string'?j.location:'') || j.categories?.location, j.isRemote || j.workplaceType==='remote'?'Remote':''].filter(Boolean).join(' · '),
    url:j.absolute_url||j.jobUrl||j.hostedUrl,description:plain(j.content||j.descriptionPlain||j.descriptionHtml),
    salary:j.compensation?.compensationTierSummary||j.salaryDescriptionPlain||'',date:j.first_published||j.publishedAt||(j.createdAt?new Date(j.createdAt).toISOString():''),source:board.provider}));
}
export async function discover(space,state,query,place,request=fetch){
  if(space==='sample')return {results:matchJobs(examples,query,place),failures:[],checked:1,total:1};
  const targets=[...boards,...state.customBoards].filter(b=>state.selectedBoards.includes(boardKey(b)));
  if(!targets.length)throw Error('Select at least one employer under Sources.');
  const results=[],failures=[];let next=0;
  async function worker(){while(next<targets.length){const b=targets[next++];try{results.push(...matchJobs(await scanBoard(b,request),query,place));}catch(e){failures.push(b.name+' ('+(e.cause?.code||e.message)+')');}}}
  await Promise.all(Array.from({length:Math.min(6,targets.length)},worker));
  if(failures.length===targets.length)throw Error('No boards responded. Check your connection or change Sources. Previous results are kept. '+failures.join(', '));
  const unique=[...new Map(results.map(j=>[j.id,j])).values()].sort((a,b)=>(Date.parse(b.date)||0)-(Date.parse(a.date)||0)||a.title.localeCompare(b.title));
  return {results:unique.slice(0,250),failures,checked:targets.length-failures.length,total:targets.length,matched:unique.length};
}
