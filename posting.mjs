import {boards, clean, normalize, plain, scanBoard, urlOf} from './model.mjs';
export async function lookupPosting(value,custom=[],request=fetch){
  const u=new URL(urlOf(value)), parts=u.pathname.split('/').filter(Boolean);
  let provider,slug,id;
  if(['job-boards.greenhouse.io','boards.greenhouse.io'].includes(u.hostname)&&parts[1]==='jobs'){provider='Greenhouse';[slug,,id]=parts;}
  if(u.hostname==='jobs.ashbyhq.com'){provider='Ashby';[slug,id]=parts;}
  if(u.hostname==='jobs.lever.co'){provider='Lever';[slug,id]=parts;}
  if(!provider||!/^[-\w.]{1,90}$/.test(slug||'')||!/^[-\w]{1,110}$/.test(id||''))throw Error('Use a direct Greenhouse, Ashby or Lever posting link, or paste the job details manually.');
  const known=[...boards,...custom].find(b=>b.provider===provider&&b.slug.toLowerCase()===slug.toLowerCase());
  const board=known||{slug,provider,name:slug};
  if(provider==='Ashby'){
    const jobs=await scanBoard(board,request);const j=jobs.find(j=>new URL(j.url).pathname.split('/').includes(id));
    if(!j)throw Error('This role is no longer listed on the employer board.');return j;
  }
  const endpoint=provider==='Greenhouse'?'https://boards-api.greenhouse.io/v1/boards/'+slug+'/jobs/'+id:'https://api.lever.co/v0/postings/'+slug+'/'+id+'?mode=json';
  const resp=await request(endpoint,{signal:AbortSignal.timeout(16000),headers:{Accept:'application/json'}});
  if(!resp.ok)throw Error('The employer did not return this posting (HTTP '+resp.status+').');
  const j=await resp.json();return normalize({title:j.title||j.text,company:clean(j.company_name||board.name),location:j.location?.name||j.categories?.location,url:j.absolute_url||j.hostedUrl||u.href,source:provider,description:plain(j.content||j.descriptionPlain||j.descriptionHtml),salary:j.salaryDescriptionPlain,date:j.first_published});
}
