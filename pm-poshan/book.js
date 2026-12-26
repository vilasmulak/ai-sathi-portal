"use strict";
const encoder=new TextEncoder(),decoder=new TextDecoder();
async function unzip(buf){
 const view=new DataView(buf),u=i=>view.getUint16(i,true),v=i=>view.getUint32(i,true),out=new Map();
 let end=buf.byteLength-22;if(v(end)!==0x06054b50||u(end+10)>150)throw Error("Excel");
 let offset=v(end+16),size=0;
 for(let i=0;i<u(end+10);i++){
  let name=decoder.decode(buf.slice(offset+46,offset+46+u(offset+28))),p=v(offset+42);
  let start=p+30+u(p+26)+u(p+28),data=new Uint8Array(buf,start,v(offset+20));
  size+=v(offset+24);if(size>45000000)throw Error("size");
  if(u(offset+10)){
   let stream=new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw')),chunks=[],n=0;
   for await(let part of stream){n+=part.length;if(n>v(offset+24))throw Error('size');chunks.push(part)}
   data=new Uint8Array(await new Blob(chunks).arrayBuffer())
  }
  out.set(name,data);offset+=46+u(offset+28)+u(offset+30)+u(offset+32)
 }return out
}
async function zip(files){
 let blocks=[],central=[],offset=0,cs=0;
 for(let [name,data] of files){
  let n=encoder.encode(name),crc=-1;
  for(let b of data){crc^=b;for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0)}
  let compressed=new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer());
  let h=new Uint8Array(30),d=new DataView(h.buffer);
  d.setUint32(0,0x04034b50,true);h[4]=20;h[8]=8;h[12]=33;
  d.setUint32(14,~crc,true);d.setUint32(18,compressed.length,true);d.setUint32(22,data.length,true);d.setUint16(26,n.length,true);
  let a=new Uint8Array(46);a.set([80,75,1,2,20]);a.set(h.slice(4),6);new DataView(a.buffer).setUint32(42,offset,true);
  blocks.push(h,n,compressed);central.push(a,n);offset+=30+n.length+compressed.length;cs+=46+n.length
 }
 let e=new Uint8Array(22),d=new DataView(e.buffer);e.set([80,75,5,6]);for(let i of [8,10])d.setUint16(i,files.size,true);
 d.setUint32(12,cs,true);d.setUint32(16,offset,true);return new Blob([...blocks,...central,e],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'})
}
const coords=k=>{let [,a,b]=k.match(/^([A-Z]+)(\d+)$/);return [col(a),+b]};
const tags=(a,n)=>[...a.getElementsByTagName(n)];
async function readBook(buf,inputOnly=false){
 let files=await unzip(buf),xml=p=>new DOMParser().parseFromString(decoder.decode(files.get('xl/'+p+'.xml')),'application/xml');
 let wb=xml('workbook'),names=tags(wb,'sheet').map(x=>x.getAttribute('name')),strings=tags(xml('sharedStrings'),'si').map(x=>x.textContent);
 let styles=[...tags(xml('styles'),'cellXfs')[0].children].map(x=>[+x.getAttribute('fillId'),+x.getAttribute('numFmtId')]);
 if(names.length!==24)throw Error('sheet count');
 let book=names.map((name,s)=>{
  let path='worksheets/sheet'+(s+1),doc=xml(path),cells={},fs=[],shared={},nr=0,nc=0;
  for(let el of tags(doc,'c')){
   let key=el.getAttribute('r'),[x,y]=coords(key),[fill,fmt]=styles[+el.getAttribute('s')],t=el.getAttribute('t');
   let f=el.querySelector('f'),v=el.querySelector('v')?.textContent;
   if(inputOnly&&f)continue;
   if(t==='inlineStr')v=el.textContent;else if(t==='s')v=strings[+v];else if(v==null||v==='')v=t==='str'?'':null;else if(!t||t==='n')v=+v;
   let c=cells[key]={key,x,y,el,v,fill,fmt,edit:!f&&fill===2};
   nr=Math.max(nr,y);nc=Math.max(nc,x);
   if(f){
    let id=f.getAttribute('si'),src=f.textContent?c:shared[id];
    if(f.textContent){c.f=f.textContent;if(id!=null)shared[id]=c}
    c.f=src.f;c.a=compile(c.f,s,y,x-src.x,y-src.y,names);fs.push(c)
   }
  }
  let area=tags(wb,'definedName').find(e=>e.getAttribute('name')==='_xlnm.Print_Area'&&+e.getAttribute('localSheetId')===s);
  let [width,height]=area?coords(area.textContent.split(':').pop().replaceAll('$','')):[nc,nr];
  // Form B keeps the transaction detail and formula in Excel, outside the printed report.
  const hiddenRows=new Set();
  if(/^प्रपत्र ब इ\.[१६]/.test(name)){
   for(let y of [4,5,6,16,49])hiddenRows.add(y);
   tags(doc,'row').find(r=>r.getAttribute('r')==='16')?.setAttribute('hidden','1')
  }
  return {formB:hiddenRows.has(16),hiddenRows,cells,fs,name,doc,nr,nc,width,height,path:'xl/'+path+'.xml'}
 });
 book.files=files;book.calc=calculator(book);return book
}
function signatureLabel(sh){
 const name=String(sh.cells.A49.val||'').split(' (मुख्याध्यापक)')[0].trim();
 return (name?name+' • ':'')+'मुख्याध्यापक'
}
function formIdentity(sh){
 const get=k=>String(sh.cells[k].val||'').replace(/\s+/g,' ').trim();
 return ['शाळेचे नाव: '+get('D3'),'केंद्र शाळा: '+get('D4'),'तालुका / जिल्हा: '+get('D5').replace(/^\/$/,''),'मोबाईल क्र.: '+get('D6'),'महिना: '+sh.cells.D7.v]
}
// Preserve the D7 validation and every calculation reference. Change only the exported layout.
function compactFormExport(sh,style){
 const make=(p,n)=>p.ownerDocument.createElementNS(p.namespaceURI,n);
 const merges=tags(sh.doc,'mergeCells')[0],refs=tags(merges,'mergeCell');
 const prev=refs.find(e=>e.getAttribute('ref')==='D7:G7');
 if(prev){
  prev.setAttribute('ref','D7:E7');
  const group=make(merges,'mergeCell');group.setAttribute('ref','F7:K7');merges.append(group);
  const centre=make(merges,'mergeCell');centre.setAttribute('ref','H3:K3');merges.append(centre);
  for(const area of ['A48:D48','G48:K48']){const m=make(merges,'mergeCell');m.setAttribute('ref',area);merges.append(m)}
  merges.setAttribute('count',String(refs.length+4))
 }
 for(let row of tags(sh.doc,'row')){
  const y=+row.getAttribute('r');
  if(sh.hiddenRows.has(y))row.setAttribute('hidden','1');
  if(y===48){
   row.setAttribute('ht','65');row.setAttribute('customHeight','1');
   if(!sh.cells.G48){const el=make(row,'c');el.setAttribute('r','G48');row.append(el);sh.cells.G48={el}}
  }
  if(y===3&&!sh.cells.H3){
   const el=make(row,'c');el.setAttribute('r','H3');row.append(el);sh.cells.H3={el}
  }
  if(y===3||y===7){row.setAttribute('ht','25');row.setAttribute('customHeight','1')}
 }
 const labels=formIdentity(sh);
 function put(k,f,text){
  let el=sh.cells[k].el;
  const formula=make(el,'f'),value=make(el,'v');
  formula.textContent=f;value.textContent=text;
  el.replaceChildren(formula,value);el.setAttribute('s',String(style));el.setAttribute('t','str')
 }
 put('G48','IF(सेटिंग!B9="","",सेटिंग!B9&" • ")&"मुख्याध्यापक"',signatureLabel(sh));
 sh.cells.G48.el.setAttribute('s',String(style+1));
 sh.cells.A48.el.setAttribute('s',String(style+2));
 sh.cells.D3.el.setAttribute('s',String(style));
 put('H3','"केंद्र शाळा: "&IF(D4=0,"",D4)',labels[1]);
 put('A7','"तालुका / जिल्हा: "&IF(D5=" / ","",D5)',labels[2]);
 put('F7','"मोबाईल क्र.: "&IF(D6=0,"",D6)',labels[3]);
}
async function exportBook(book){
 let files=new Map(book.files);
 const styles=new DOMParser().parseFromString(decoder.decode(files.get('xl/styles.xml')),'application/xml');
 const formats=tags(styles,'cellXfs')[0],style=formats.children.length;
 for(const side of ['center','right','left']){
 const xf=styles.createElementNS(formats.namespaceURI,'xf'),alignment=styles.createElementNS(formats.namespaceURI,'alignment');
 for(let [k,v] of Object.entries({fontId:0,numFmtId:0,fillId:0,borderId:0,xfId:0,applyAlignment:1}))xf.setAttribute(k,String(v));
 alignment.setAttribute('horizontal',side);alignment.setAttribute('vertical',side==='center'?'center':'bottom');alignment.setAttribute('shrinkToFit','1');
 xf.append(alignment);formats.append(xf);
 }
 formats.setAttribute('count',String(formats.children.length));
 files.set('xl/styles.xml',encoder.encode(new XMLSerializer().serializeToString(styles)));
 for(let sh of book){
  for(let c of Object.values(sh.cells)){
   if(!c.edit&&!c.f)continue;
   let v=c.f?c.val:c.v,e=c.el;
   e.querySelector('is')?.remove();e.querySelector('v')?.remove();e.removeAttribute('t');
   if(v==null)continue;
   if(!c.f&&typeof v==='string'){
    let make=name=>e.ownerDocument.createElementNS(e.namespaceURI,name),is=make('is'),t=make('t');
    t.setAttributeNS('http://www.w3.org/XML/1998/namespace','xml:space','preserve');
    t.textContent=v;is.append(t);e.setAttribute('t','inlineStr');e.append(is);continue
   }
   let node=e.ownerDocument.createElementNS(e.namespaceURI,'v');node.textContent=v;
   if(typeof v==='string')e.setAttribute('t','str');
   e.append(node)
  }
  if(sh.formB)compactFormExport(sh,style);
  files.set(sh.path,encoder.encode(new XMLSerializer().serializeToString(sh.doc)))
 }
 return zip(files)
}
