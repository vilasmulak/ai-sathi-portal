"use strict";
// Limit edits to template labels, never free text entered by a school.
function printedLabel(sh,key,text){
 if(sh.formB){
  if(key==='F10')return '';
  if(key==='A2')return text.replace(/\s*[—–-]?\s*महिना खालील पिवळ्या घरातून निवडा.*$/u,'');
  if(key==='A39')return text.replace(/\s*\(मागणी सूत्राने सुचवली आहे[^)]*\)\s*$/u,'')
 }
 if(key==='A3'&&sh.name?.startsWith('नोंदवही')&&text.startsWith('महिना निवडा'))return 'महिना';
 if(key==='A2'&&/^(दैनंदिन |आवक इ\.)/.test(sh.name))return '';
 return text
}
// One A4 page per monthly form. Draw locally so Marathi shaping uses the device fonts.
function reportCanvas(sh,display,scale=4){
 const wide=sh.width>12,W=wide?842:595,H=wide?595:842;
 const canvas=document.createElement('canvas');canvas.width=W*scale;canvas.height=H*scale;
 const ctx=canvas.getContext('2d');ctx.scale(scale,scale);ctx.fillStyle='#fff';ctx.fillRect(0,0,W,H);
 const cols=Array(sh.width).fill(10),rows=Array(sh.height).fill(16);
 for(const c of tags(sh.doc,'col'))cols.fill(+c.getAttribute('width')||10,+c.getAttribute('min')-1,+c.getAttribute('max'));
 for(const r of tags(sh.doc,'row'))if(+r.getAttribute('r')<=sh.height&&r.getAttribute('ht'))rows[+r.getAttribute('r')-1]=+r.getAttribute('ht');
 for(const y of sh.hiddenRows)rows[y-1]=0;
 if(sh.formB){rows[2]=28;rows[6]=24;rows[47]=70;for(const y of [35,36,37])if(formSpace(sh,1,y))rows[y-1]=0;for(const y of [12,38,40,45,47])rows[y-1]=7}
 const edges=(arr,n)=>{let sum=arr.reduce((a,b)=>a+b,0),v=0;return [15,...arr.map(a=>15+(n-30)*(v+=a)/sum)]};
 const xs=edges(cols,W);
 const receiptLines={};
 if(sh.formB){
  ctx.font='9px "Noto Sans Devanagari", "Nirmala UI", Mangal, "Noto Sans", sans-serif';
  for(const y of [14,15]){
   const text=String(sh.cells['D'+y]?.val||'');
   if(!text)continue;
   const lines=[];
   for(const entry of text.split(/\s*\|\s*/)){
    const joined=lines.at(-1)+' | '+entry;
    if(lines.length&&ctx.measureText(joined).width<xs[sh.width]-xs[3]-7)lines[lines.length-1]=joined;
    else lines.push(entry)
   }
   receiptLines[y]=lines.join('\n');
   rows[y-1]=Math.max(rows[y-1],Math.min(150,lines.length*18+6))
  }
 }
 const ys=edges(rows,H);
 ctx.textAlign='center';ctx.textBaseline='middle';ctx.lineWidth=.45;ctx.strokeStyle='#333';
 function wrap(t,w){
  let lines=[];
  for(let p of t.split('\n')){
   let line='';
   for(let word of p.trim().split(/\s+/)){
    let next=line?line+' '+word:word;
    if(line&&ctx.measureText(next).width>w){lines.push(line);line=word}else line=next
   }lines.push(line)
  }return lines
 }
 for(let y=1;y<=sh.height;y++)for(let x=1;x<=sh.width;x++){
  if(sh.formB&&y===48){
   if(x!==1)continue;
   ctx.save();ctx.fillStyle='#000';ctx.font='bold 10px "Noto Sans Devanagari", "Nirmala UI", Mangal, "Noto Sans", sans-serif';
   ctx.textAlign='left';ctx.fillText(sh.cells.A48.v,xs[0]+8,ys[48]-10,195);
   ctx.textAlign='right';ctx.fillText(signatureLabel(sh),xs[sh.width]-8,ys[48]-10,310);
   ctx.restore();continue
  }
  if(sh.formB&&(y===3||y===7)){
   if(x!==1)continue;
   const line=formIdentity(sh).slice(y===3?0:2,y===3?2:5).join('   |   '),l=xs[0],t=ys[y-1],w=xs[sh.width]-l,h=ys[y]-t;
   ctx.fillStyle='#fff';ctx.fillRect(l,t,w,h);ctx.strokeRect(l,t,w,h);
   ctx.fillStyle='#000';
   ctx.font='bold '+(y===3?11.5:10)+'px "Noto Sans Devanagari", "Nirmala UI", Mangal, "Noto Sans", sans-serif';
   ctx.fillText(line,l+w/2,t+h/2+.3,w-8);
   continue
  }
  const k=letter(x)+y;if(sh.formB&&k==="F10")continue;if(sh.hiddenRows.has(y)||sh.skip.has(k)||formSpace(sh,x,y))continue;
  let c=sh.cells[k]||{},l=xs[x-1],t=ys[y-1],w=xs[Math.min(sh.width,x+(c.w||1)-1)]-l,h=ys[Math.min(sh.height,y+(c.h||1)-1)]-t;
  let header=y===1||[3,4].includes(c.fill),s=printedLabel(sh,k,String(display(c)??'').trim());
  ctx.fillStyle='#fff';
  ctx.fillRect(l,t,w,h);ctx.strokeRect(l,t,w,h);
  if(!s)continue;
  if(x===4&&receiptLines[y])s=receiptLines[y];
  if(/ {5,}/.test(s)){
   const parts=s.split(/ {5,}/),space=(w-8)/parts.length;
   ctx.fillStyle='#000';ctx.font='bold 8px "Noto Sans Devanagari", "Nirmala UI", Mangal, "Noto Sans", sans-serif';
   parts.forEach((part,j)=>ctx.fillText(part,l+4+(j+.5)*space,t+h/2,space-5));
   continue
  }
  let size=y===1?12:wide?7.5:receiptLines[y]&&x===4?9:9.5,lines;
  for(;;){
   ctx.font=(header?'bold ':'')+size+'px "Noto Sans Devanagari", "Nirmala UI", Mangal, "Noto Sans", "DejaVu Sans", sans-serif';
   lines=wrap(s,w-3);
   if(lines.length*size*1.34<=h-1&&lines.every(v=>ctx.measureText(v).width<=w-3))break;
   if(size<=4)throw Error(k);
   size-=.25
  }
  ctx.fillStyle='#000';
  lines.forEach((v,j)=>ctx.fillText(v,l+w/2,t+h/2+(j-(lines.length-1)/2)*size*1.34+.3))
 }
 return canvas
}
async function monthlyPDF(sh,display){
 const pages=Array.isArray(sh)?sh:[sh];
 const chunks=[],offsets=[0];let pos=0;
 function add(v){if(typeof v==='string')v=encoder.encode(v);chunks.push(v);pos+=v.size??v.byteLength}
 function object(n,s){offsets[n]=pos;add(n+' 0 obj\n'+s+'\n')}
 add('%PDF-1.4\n');
 object(1,'<< /Type /Catalog /Pages 2 0 R >>\nendobj');
 object(2,'<< /Type /Pages /Kids ['+pages.map((_,i)=>(3+i*3)+' 0 R').join(' ')+'] /Count '+pages.length+' >>\nendobj');
 for(const [i,sh] of pages.entries()){
 const id=3+i*3;
 const scale=typeof sh==="function"?3:4;
 const canvas=(typeof sh==="function"?sh():reportCanvas(sh,display)),W=canvas.width/scale,H=canvas.height/scale;
 const jpeg=await new Promise((ok,fail)=>canvas.toBlob(v=>v?ok(v):fail(Error('JPEG')),'image/jpeg',scale===3?.89:.95));

 object(id,'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 '+W+' '+H+'] /Resources << /XObject << /FormImage '+(id+1)+' 0 R >> >> /Contents '+(id+2)+' 0 R >>\nendobj');
 object(id+1,'<< /Type /XObject /Subtype /Image /Width '+canvas.width+' /Height '+canvas.height+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+jpeg.size+' >>\nstream');
 add(jpeg);add('\nendstream\nendobj\n');
 const stream='q '+W+' 0 0 '+H+' 0 0 cm /FormImage Do Q\n';
 object(id+2,'<< /Length '+stream.length+' >>\nstream\n'+stream+'endstream\nendobj');
 canvas.width=1;canvas.height=1;
 }
 const start=pos;add('xref\n0 '+offsets.length+'\n0000000000 65535 f \n');
 for(let off of offsets.slice(1))add(String(off).padStart(10,'0')+' 00000 n \n');
 add('trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+start+'\n%%EOF\n');
 return new Blob(chunks,{type:'application/pdf'})
}
