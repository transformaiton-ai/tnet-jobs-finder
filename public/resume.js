export async function readResume(file,call){
  if(/\.pdf$/i.test(file.name)){
    const pdfjs=await import('./assets/pdf.min.mjs');
    pdfjs.GlobalWorkerOptions.workerSrc='/assets/pdf.worker.min.mjs';
    const doc=await pdfjs.getDocument({data:new Uint8Array(await file.arrayBuffer()),isEvalSupported:false,useSystemFonts:true}).promise;
    try{if(doc.numPages>80)throw Error('Use a résumé of 80 pages or fewer.');
      const lines=[];for(let i=1;i<=doc.numPages;i++){const page=await doc.getPage(i);const txt=await page.getTextContent();lines.push(txt.items.map(x=>x.str+(x.hasEOL?'\n':' ')).join(''));}return lines.join('\n\n');
    }finally{await doc.destroy();}
  }
  if(/\.docx$/i.test(file.name)){
    const data=await new Promise((ok,fail)=>{const reader=new FileReader();reader.onload=()=>ok(reader.result.split(',')[1]);reader.onerror=fail;reader.readAsDataURL(file);});
    const xml=(await call('import',{data})).result;
    const dom=new DOMParser().parseFromString(xml,'application/xml');
    if(dom.querySelector('parsererror'))throw Error('Unreadable DOCX text.');
    return [...dom.getElementsByTagNameNS('*','p')].map(p=>[...p.getElementsByTagNameNS('*','t')].map(t=>t.textContent).join('')).join('\n');
  }
  return await file.text();
}
