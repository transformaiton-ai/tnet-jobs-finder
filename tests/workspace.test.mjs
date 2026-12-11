import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {openStore,saveJob,moveJob,recordDocument,examples,initial,discover,scanBoard,urlOf,normalize,evidence,boards,boardKey} from '../model.mjs';
import {localPlan} from '../assistant.mjs';
import {lookupPosting} from '../posting.mjs';

test('sample and live are isolated and survive reopening',()=>{
  const folder=fs.mkdtempSync(path.join(os.tmpdir(),'tnet-test-'));
  let db=openStore(folder);
  try{
    db.change('sample',s=>{const j=saveJob(s,examples[0]);moveJob(s,j.id,'Interview');recordDocument(s,j.id,'Practice','Interview questions');});
    assert.equal(db.read('live').jobs.length,0);db.close();db=openStore(folder);
    assert.equal(db.read('sample').jobs[0].stage,'Interview');assert.equal(db.read('sample').docs.length,1);
    assert.throws(()=>db.change('sample',s=>{s.docs=[];moveJob(s,'missing','Offer');}));
    assert.equal(db.read('sample').docs.length,1);
  }finally{db.close();fs.rmSync(folder,{recursive:true,force:true});}
});
test('duplicate URL variants reuse an application',()=>{
  const s=initial('live');const j={company:'Example',title:'QA Lead',url:'https://jobs.example.com/a?ref=news&team=1#role'};
  saveJob(s,j);saveJob(s,{...j,url:'https://jobs.example.com/a?team=1'});assert.equal(s.jobs.length,1);
  assert.throws(()=>urlOf('javascript:void(0)'));assert.throws(()=>normalize({title:'',company:'A'}));
});
test('the three board adapters normalize provider fields',async()=>{
  const configs=[
    ['Greenhouse',{jobs:[{title:'QA Engineer',location:{name:'Remote'},absolute_url:'https://example.com/g',content:'&lt;p&gt;SQL&lt;/p&gt;'}]}],
    ['Ashby',{jobs:[{title:'QA Engineer',location:'US',isRemote:true,jobUrl:'https://example.com/a',descriptionPlain:'SQL',isListed:true},{isListed:false}]}],
    ['Lever',[{text:'QA Engineer',categories:{location:'Remote'},hostedUrl:'https://example.com/l',descriptionPlain:'SQL'}]]
  ];
  for(const [provider,body] of configs){
    const list=await scanBoard({name:'Test Co',slug:'test',provider},async()=>({ok:true,json:async()=>body}));
    assert.equal(list.length,1);assert.equal(list[0].description,'SQL');assert.match(list[0].location,/Remote/i);
  }
});
test('partial and total board failures stay distinct from zero matches',async()=>{
  const s=initial('live');s.selectedBoards=boards.slice(0,2).map(boardKey);
  const feed=async url=>url.includes('greenhouse')?{ok:false,status:429}:{ok:true,json:async()=>({jobs:[]})};
  const partial=await discover('live',s,'QA','',feed);assert.equal(partial.checked,1);assert.equal(partial.failures.length,1);assert.deepEqual(partial.results,[]);
  await assert.rejects(discover('live',s,'QA','',async()=>{throw Error('offline');}),/No boards responded/);
});
test('ALO scopes search, save, stage and keyword evidence to the requested role',async()=>{
  const s=initial('sample');const p=localPlan('Find remote QA jobs',s);assert.equal(p.query,'QA');assert.equal(p.place,'Remote');
  s.results=(await discover('sample',s,p.query,p.place)).results;assert.equal(s.results.length,2);
  const plan=localPlan('save the first result',s);assert.equal(plan.id,s.results[0].id);
  const j=saveJob(s,s.results[0]);assert.equal(localPlan('Move it to Interview',s,j.id).stage,'Interview');
  assert.deepEqual(evidence(s.profile,j).matched,['Playwright','Selenium','API testing']);
});
test('posting lookup uses official board endpoints and supports closed roles',async()=>{
 const post=await lookupPosting('https://job-boards.greenhouse.io/anthropic/jobs/123',[],async url=>{assert.equal(url,'https://boards-api.greenhouse.io/v1/boards/anthropic/jobs/123');return {ok:true,json:async()=>({title:'Test',absolute_url:'https://job-boards.greenhouse.io/anthropic/jobs/123',content:'<p>SQL</p>'})};});
 assert.equal(post.company,'Anthropic');assert.equal(post.description,'SQL');
 await assert.rejects(lookupPosting('https://example.com/123'),/direct Greenhouse/);
 await assert.rejects(lookupPosting('https://jobs.ashbyhq.com/linear/missing',[],async()=>({ok:true,json:async()=>({jobs:[]})})),/no longer listed/);
});
