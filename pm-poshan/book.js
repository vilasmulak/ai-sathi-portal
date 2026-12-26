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
function formSpace(sh,x,y){
 if(!sh.formB)return false;
 if(y>=35&&y<=37)return !sh.cells['B'+y]?.val;
 if([12,38,40,45,47].includes(y))return true;
 if(y>=8&&y<=11&&x>4)return !(y===10&&x===6);
 if((y===14||y===15)&&x>=4)return !sh.cells['D'+y]?.val;
 return y>=42&&y<=44&&x>7
}
function formIdentity(sh){
 const get=k=>String(sh.cells[k].val||'').replace(/\s+/g,' ').trim();
 return ['शाळेचे नाव: '+get('D3'),'केंद्र शाळा: '+get('D4'),'तालुका / जिल्हा: '+get('D5').replace(/^\/$/,''),'मोबाईल क्र.: '+get('D6'),'महिना: '+sh.cells.D7.v]
}
// Preserve the D7 validation and every calculation reference. Change only the exported layout.
async function exportReports(book){
 const files=new Map(),put=(p,s)=>files.set(p,encoder.encode(s));
 const esc=s=>String(s).replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g,'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
 const ns='http://schemas.openxmlformats.org/spreadsheetml/2006/main',rel='http://schemas.openxmlformats.org/officeDocument/2006/relationships',pack='http://schemas.openxmlformats.org/package/2006/relationships',mime='application/vnd.openxmlformats-officedocument.spreadsheetml.';
 let types='<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/xl/workbook.xml" ContentType="'+mime+'sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="'+mime+'styles+xml"/>';
 put('_rels/.rels','<Relationships xmlns="'+pack+'"><Relationship Id="rId1" Type="'+rel+'/officeDocument" Target="xl/workbook.xml"/></Relationships>');
 let links='<Relationships xmlns="'+pack+'"><Relationship Id="styles" Type="'+rel+'/styles" Target="styles.xml"/>',sheets='';
 const styles=new DOMParser().parseFromString(decoder.decode(book.files.get('xl/styles.xml')),'application/xml');
 const formats=tags(styles,'cellXfs')[0],style=formats.children.length;
 for(const side of ['center','right','left']){
  const xf=styles.createElementNS(formats.namespaceURI,'xf'),a=styles.createElementNS(formats.namespaceURI,'alignment');
  for(let [k,v] of Object.entries({fontId:0,numFmtId:0,fillId:0,borderId:0,xfId:0,applyAlignment:1}))xf.setAttribute(k,String(v));
  a.setAttribute('horizontal',side);a.setAttribute('vertical',side==='center'?'center':'bottom');a.setAttribute('shrinkToFit','1');xf.append(a);formats.append(xf)
 }
 formats.setAttribute('count',String(formats.children.length));
 put('xl/styles.xml',new XMLSerializer().serializeToString(styles));
 for(const [j,sh] of book.slice(8).entries()){
  const id=j+1,path='worksheets/sheet'+id+'.xml',wide=sh.doc.querySelector('pageSetup')?.getAttribute('orientation')==='landscape';
  sheets+='<sheet name="'+esc(sh.name)+'" sheetId="'+id+'" r:id="r'+id+'"/>';
  links+='<Relationship Id="r'+id+'" Type="'+rel+'/worksheet" Target="'+path+'"/>';
  types+='<Override PartName="/xl/'+path+'" ContentType="'+mime+'worksheet+xml"/>';
  const widths=Array(sh.width).fill(12),heights={};
  for(const c of tags(sh.doc,'col'))widths.fill(+c.getAttribute('width')||12,+c.getAttribute('min')-1,+c.getAttribute('max'));
  for(const r of tags(sh.doc,'row'))heights[r.getAttribute('r')]=+r.getAttribute('ht')||18;
  let xml='<worksheet xmlns="'+ns+'"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><cols>'+widths.map((w,i)=>'<col min="'+(i+1)+'" max="'+(i+1)+'" width="'+w+'" customWidth="1"/>').join('')+'</cols><sheetData>';
  const merge=[],labels=sh.formB?formIdentity(sh):[];
  let row=0;
  for(let y=1;y<=Math.min(sh.nr,sh.height);y++){
   if(sh.hiddenRows.has(y)||([8,9].includes(j+8)&&y>4&&!sh.cells['A'+y]?.val))continue;
   row++;
   const special=sh.formB&&[3,7,48].includes(y);
   let height=special?(y===48?65:26):heights[y]||18;
   const receipts=sh.formB&&[14,15].includes(y)&&sh.cells['D'+y]?.val;
   const lines=[];
   if(receipts){
    const limit=Math.floor(widths.slice(3).reduce((a,b)=>a+b,0)*.92);
    for(const entry of String(receipts).split(/\s*\|\s*/)){
     const joined=lines.at(-1)+' | '+entry;
     if(lines.length&&joined.length<=limit)lines[lines.length-1]=joined;
     else lines.push(entry)
    }
    height=Math.min(409,Math.max(height,8+18*lines.reduce((n,l)=>n+Math.ceil(l.length/limit),0)))
   }
   xml+='<row r="'+row+'" ht="'+height+'" customHeight="1">';
   function cell(x,v,s,w=1,h=1){
    const ref=letter(x)+row;
    if(w>1||h>1)merge.push('<mergeCell ref="'+ref+':'+letter(x+w-1)+(row+h-1)+'"/>');
    xml+='<c r="'+ref+'" s="'+s+'"'+(v==null||v===''?'/>':typeof v==='number'?'><v>'+v+'</v></c>':' t="inlineStr"><is><t xml:space="preserve">'+esc(v)+'</t></is></c>')
   }
   if(special){
    if(y===3){const split=labels[1].length>32?6:7;cell(1,labels[0],style,split);cell(split+1,labels[1],style,11-split)}
    if(y===7){cell(1,labels[2],style,5);cell(6,labels[3],style,3);cell(9,labels[4],style,3)}
    if(y===48){cell(1,sh.cells.A48.v,style+2,4);cell(7,signatureLabel(sh),style+1,5)}
   }else for(let x=1;x<=sh.width;x++){
    let k=letter(x)+y,c=sh.cells[k];if(!c||sh.skip.has(k)||formSpace(sh,x,y))continue;
    cell(x,receipts&&x===4?lines.join('\n'):c.f?c.val:c.v,+c.el.getAttribute('s'),Math.min(c.w||1,sh.width-x+1),c.h||1)
   }
   xml+='</row>'
  }
  xml+='</sheetData>'+(merge.length?'<mergeCells count="'+merge.length+'">'+merge.join('')+'</mergeCells>':'');
  put('xl/'+path,xml+'<pageMargins left="0.25" right="0.25" top="0.3" bottom="0.3" header="0" footer="0"/><pageSetup paperSize="9" orientation="'+(wide?'landscape':'portrait')+'" fitToWidth="1" fitToHeight="'+(id<=6?0:1)+'"/></worksheet>')
 }
 put('xl/workbook.xml','<workbook xmlns="'+ns+'" xmlns:r="'+rel+'"><sheets>'+sheets+'</sheets></workbook>');
 put('xl/_rels/workbook.xml.rels',links+'</Relationships>');put('[Content_Types].xml',types+'</Types>');
 return zip(files)
}
