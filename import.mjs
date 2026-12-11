import {inflateRawSync} from 'node:zlib';
export function docxXml(bytes){
  const min=Math.max(0,bytes.length-65557);
  let end=bytes.length-22;
  while(end>=min&&bytes.readUInt32LE(end)!==0x06054b50)end--;
  if(end<min)throw Error('This file is not a readable DOCX archive.');
  let pos=bytes.readUInt32LE(end+16);
  while(pos+46<=end&&bytes.readUInt32LE(pos)===0x02014b50){
    const length=bytes.readUInt16LE(pos+28),extra=bytes.readUInt16LE(pos+30),comment=bytes.readUInt16LE(pos+32);
    const name=bytes.toString('utf8',pos+46,pos+46+length);
    if(name==='word/document.xml'){
      const offset=bytes.readUInt32LE(pos+42),size=bytes.readUInt32LE(pos+20);
      if(bytes.readUInt32LE(offset)!==0x04034b50)break;
      const start=offset+30+bytes.readUInt16LE(offset+26)+bytes.readUInt16LE(offset+28);
      if(bytes.readUInt32LE(pos+24)>12*1024*1024||start+size>bytes.length)throw Error('This document is too large.');
      const data=bytes.subarray(start,start+size);const method=bytes.readUInt16LE(pos+10);
      if(method===0)return data.toString('utf8');
      if(method===8)return inflateRawSync(data,{maxOutputLength:12*1024*1024}).toString('utf8');
      break;
    }
    pos+=46+length+extra+comment;
  }
  throw Error('Could not read the main DOCX document. Paste your résumé text instead.');
}
