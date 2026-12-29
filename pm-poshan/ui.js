"use strict";
const $=id=>document.getElementById(id),message=v=>$('msg').textContent=v;
function options(el,list){el.replaceChildren(...list.map(v=>new Option(v,v)))}
async function start(buf,initial,persist){
 message('२४ शीट्सची गणना सुरू आहे…');
 const b=await readBook(buf),names=b.map(h=>h.name),fields=new Map();
 let page=0,queue=Promise.resolve(),pending=0,failed=false;
 for(let [i,h] of b.entries()){
  h.skip=new Set();h.links={};
  for(let m of tags(h.doc,'mergeCell')){
   let [a,z]=m.getAttribute('ref').split(':'),[x,y]=coords(a),[u,v]=coords(z);
   if(h.cells[a])Object.assign(h.cells[a],{w:u-x+1,h:v-y+1});
   for(let j=y;j<=v;j++)for(let l=x;l<=u;l++)if(j!==y||l!==x)h.skip.add(letter(l)+j)
  }
  // Excel lets these labels overflow into the unoccupied cells to the right.
  const labels=i<18?[]:i<20?['F10','A48','A49']:i<22?['A38','A39']:['A46'];
  for(let k of labels){
   const c=h.cells[k];if(!c)continue;
   let end=c.x;
   while(end<h.width){
    let key=letter(end+1)+c.y,n=h.cells[key];
    if(n&&(n.f||n.edit||n.v!=null))break;
    h.skip.add(key);end++
   }
   c.w=end-c.x+1
  }
  for(let a of tags(h.doc,'hyperlink'))h.links[a.getAttribute('ref')]=names.indexOf((a.getAttribute('location')||'').split('!')[0].replaceAll("'",""));
  for(let c of Object.values(h.cells))if(c.edit&&!h.skip.has(c.key))fields.set(i+'_'+c.key,c)
 }
 const value=c=>c?.f?c.val:c?.v,at=(i,k)=>value(b[i].cells[k]);
 const sequence=(i,col,start,n)=>Array.from({length:n},(_,j)=>at(i,col+(j+start))).filter(Boolean);
 const monthList=()=>sequence(2,'F',3,12);
 function update(data){
  let prev=[];
  try{
   for(let [key,v] of Object.entries(data)){
    let c=fields.get(key);if(!c||!(v==null||typeof v==='string'||Number.isFinite(v)))throw Error(key);
    prev.push([c,c.v]);c.v=v
   }
   b.calc()
  }catch(e){for(let [c,v] of prev)c.v=v;b.calc();throw e}
 }
 update(initial||{});
 let conflict=false;
 function save(){
  let data=Object.fromEntries([...fields].map(([k,c])=>[k,c.v]));
  pending++;
  $('retry').hidden=true;
  $('saveinfo').textContent='बदल जतन होत आहेत. पान बंद करू नका.';
  $('savebar').dataset.state='pending';
  message('जतन करत आहोत…');
  const notice=setTimeout(()=>{if(pending)$('savebar').hidden=false},1800);
  queue=queue.then(()=>{
   if(conflict)throw Error('revision-conflict');
   return persist(data)
  }).then(()=>{failed=false}).catch(err=>{
   failed=true;conflict=err?.message==='revision-conflict'
  }).finally(()=>{
   clearTimeout(notice);
   if(--pending)return;
   $('savebar').hidden=!failed;
   $('retry').hidden=!failed||conflict;
   $('savebar').dataset.state=failed?'error':'saved';
   $('saveinfo').textContent=conflict?'दुसऱ्या ठिकाणी नोंदी बदलल्या आहेत. बदल स्वतंत्रपणे नोंदवा. अहवालातून मूळ नोंदी परत मिळणार नाहीत.':failed?'बदल जतन झाले नाहीत. पान बंद करू नका. पुन्हा प्रयत्न करा.':'';
   message(failed?'बदल अजून जतन झालेले नाहीत.':'बदल जतन झाले.')
  })
 }
 $('retry').onclick=()=>{if(!pending&&failed&&!conflict)save()};
 $('safeCopy').onclick=()=>$('export').click();
 window.onbeforeunload=e=>{if(pending||failed){e.preventDefault();e.returnValue=true}};
 function control(td,c){
  let {key,x,y,v,fmt}=c,list,date=fmt===164||fmt===14||page===6&&x===2&&y<9||[4,5].includes(page)&&x===2;
  if(page===0||page>=18)list=monthList();
  if(page===6&&y>=13&&x>=2&&x<=7)list=['',...Array.from({length:20},(_,i)=>i+1)];
  if(page===3&&x===6)list=['',...sequence(6,'P',5,20),'सुट्टी'];
  if(page===4&&x===5||page===5&&x===3)list=['','इ.१-५','इ.६-८'];
  if(page===5&&x===4)list=['','उसनवार/लोकसहभाग','परत/खराब'];
  if(page===5&&x===5)list=['',...sequence(10,'B',6,20)];
  let text=page===2&&(y<10||y>25)||page===3&&x===7||page===4&&[3,4,26].includes(x)||page===5&&x===7||page===7&&x===2||page===6&&x===3&&y<9;
  let el=document.createElement(list?'select':'input'),label=document.createElement('span');
  if(list)options(el,list.includes(v)||!v?list:[...list,v]);
  else if(date)el.type='date';else if(!text)el.inputMode='decimal';
  el.setAttribute('aria-label',b[page].name+' '+key);el.dataset.key=key;
  el.value=date&&v?iso(v):typeof v==='number'?+v.toPrecision(13):v??'';
  if(page===2&&key==='B10'||page===3&&y>4&&!at(3,'A'+y))el.disabled=true;
  if(date&&[4,5].includes(page)){el.min='2026-04-01';el.max='2027-03-31'}
  label.className='pv';label.textContent=date&&el.value?el.value.split('-').reverse().join('-'):el.value;td.append(el,label);
  el.onchange=()=>{
   let a=el.value.trim(),n=!a?null:(list&&page!==6)||text?a:date?serial(a):Number(a.replace(/[०-९]/g,d=>d.charCodeAt(0)-2406));
   try{
    if(date&&a&&el.min&&(a<el.min||a>el.max)||page===6&&list&&n!=null&&(!Number.isInteger(n)||n<1||n>20)||typeof n==='number'&&(!Number.isFinite(n)||n<0||page===3&&!Number.isInteger(n))||page===2&&key==='B14'&&!(n>0))throw Error();
    update({[page+'_'+key]:n});save();label.textContent=date&&el.value?el.value.split('-').reverse().join('-'):el.value;refresh()
   }catch{message('नोंद तपासा. मागील मूल्य कायम ठेवले आहे.');el.value=date&&c.v?iso(c.v):c.v??''}
  }
 }
 function display(c){
  let v=value(c);
  if(typeof v!=='number')return v??'';
  if((c.fmt===164||c.fmt===14)&&v>0)return iso(v).split('-').reverse().join('-');
  return c.fmt===165?v.toFixed(3):String(+v.toPrecision(12))
 }
 function monthChanges(){
  const changes={},month=at(0,'D5');
  for(let i=18;i<24;i++){
   const key=i<20?'D7':'B3';
   if(at(i,key)!==month)changes[i+'_'+key]=month
  }
  return changes
 }
 $('allMonths').onclick=()=>{
  const changes=monthChanges();
  if(!Object.keys(changes).length)return;
  try{update(changes);save();refresh()}
  catch{message('महिना बदलता आला नाही. अहवाल तपासा.')}
 };
 function compareMonth(){
  const overview=at(0,'D5'),current=page>=18?at(page,page<20?'D7':'B3'):null;
  $('alignbar').hidden=!current||current===overview;
  $('compare').textContent=current?'या अहवालाचा महिना '+current+'  •  मुख्य पटलाचा महिना '+overview:''
 }
 $('useMonth').onclick=()=>{
  if(page<18)return;
  const k=page<20?'D7':'B3';
  update({[page+'_'+k]:at(0,'D5')});save();show(page)
 };
 function openingCount(){
  let n=0,total=0;
  for(let y=6;y<=25;y++)if(at(10,'B'+y))for(let i of [10,11]){
   total++;if(at(i,'C'+y)!=null&&at(i,'C'+y)!=='')n++
  }
  $('opening').dataset.complete=n===total?'yes':'no';
  $('stockCount').textContent=n===total?'सर्व नोंदी पूर्ण':(total-n).toLocaleString('mr-IN')+' नोंदी बाकी'
 }
 let stockInputs=[];
 $('openStock').onclick=()=>{
  stockInputs=[];$('stockBody').replaceChildren();$('stockError').textContent='';
  for(let y=6;y<=25;y++){
   const name=at(10,'B'+y);if(!name)continue;
   const row=$('stockBody').insertRow();row.insertCell().textContent=name;
   for(const i of [10,11]){
    const input=document.createElement('input'),key=i+'_C'+y;
    input.inputMode='decimal';input.value=String(at(i,'C'+y)??'');input.placeholder='—';
    input.setAttribute('aria-label',name+' '+(i===10?'इ.१–५':'इ.६–८'));
    row.insertCell().append(input);stockInputs.push({key,input})
   }
  }
  $('stockDialog').showModal()
 };
 $('cancelStock').onclick=()=>$('stockDialog').close();
 $('saveStock').onclick=()=>{
  const changes={};let replaced=0;
  for(const {key,input} of stockInputs){
   const text=input.value.trim().replace(/[०-९]/g,d=>d.charCodeAt(0)-2406);
   if(text&&(!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(text)||!Number.isFinite(+text))){
    $('stockError').textContent='शिल्लक शून्य किंवा त्यापेक्षा मोठ्या अंकांत लिहा. उदा. १२.५००';input.focus();return
   }
   const v=text===''?null:+text,old=fields.get(key).v;
   if(v!==old){changes[key]=v;if(old!=null&&old!=='')replaced++}
  }
  if(replaced&&!confirm(replaced+' जुन्या नोंदी बदलतील. शिल्लक जतन करायची का?'))return;
  try{
   if(Object.keys(changes).length){update(changes);save();refresh()}
   $('stockDialog').close()
  }catch{$('stockError').textContent='शिल्लक तपासा. बदल लागू झाले नाहीत.'}
 };
 function balanceView(){
  const m=monthList().indexOf(at(0,'D5')),body=$('balanceRows');
  body.replaceChildren();if(m<0)return;
  let negative=0;
  for(let j=0;j<20;j++){
   const item=at(10,'B'+(6+j));if(!item)continue;
   const row=body.insertRow();row.insertCell().textContent=item;
   for(const sheet of [12,13]){
    const qty=k=>Number(at(sheet,letter(4+j)+(6+6*m+k)))||0;
    const amounts=[qty(0),qty(1)+qty(2),qty(3)+qty(4),qty(5)];
    amounts.forEach((v,k)=>{
     const td=row.insertCell();td.textContent=(Math.round(v*1000)/1000).toFixed(3);
     if(k===3){td.className='closing';if(v<-.0005){negative++;td.className='shortage'}}
    })
   }
  }
  $('balanceTitle').textContent='मासिक साठा • '+at(0,'D5')+'  —  '+(negative?negative+' ऋण शिल्लक नोंदी तपासा':'तपशील पहा');
  $('balanceTitle').style.color=negative?'#9b2b19':'#075b53'
 }
 function refresh(){
  if(page===0)balanceView();
  openingCount();
  compareMonth();
  let sh=b[page];
  if(page===4||page===5){
   let end=6;
   for(let c of Object.values(sh.cells))if(c.edit&&c.v!=null&&c.v!=='')end=Math.max(end,c.y);
   for(let row of $('pane').querySelectorAll('tr'))row.className=+row.dataset.row>end?'extra':+row.dataset.row===5?'fixed':'';
  }
  for(let el of $('pane').querySelectorAll('[data-output]')){
   const c=sh.cells[el.dataset.output];el.textContent=display(c);
   if(sh.formB&&['D14','D15'].includes(c.key))el.className=c.val?'f'+c.fill:'blankSpace'
  }
  $('stats').replaceChildren();
  if(page===0){
   $('period').value=at(0,'D5');
   const different=Object.keys(monthChanges()).length;
   $('allMonths').hidden=!different;$('sixPDF').hidden=!!different;
   $('monthStatus').textContent=different?'६ पैकी '+different+' अहवालांचा महिना वेगळा आहे. निवडलेला महिना — '+at(0,'D5'):'प्रपत्र ब व दोन्ही नोंदवह्या • सर्व ६ अहवाल — '+at(0,'D5');
   $('school').textContent=at(2,'B3')||'शाळेची माहिती भरा';
   $('place').textContent=[at(2,'B4'),at(2,'B5'),at(2,'B6')].filter(Boolean).join('  •  ')||'सेटिंगमध्ये शाळा आणि केंद्राची नोंद करा'
  }
  if(page===0)for(let [title,key] of [['चालू दिवस','B10'],['ताटे • इ. १–५','C10'],['ताटे • इ. ६–८','D10'],['तांदूळ (कि.ग्रॅ.)','E10'],['एकूण खर्च (₹)','D12']]){
   let div=document.createElement('div'),n=document.createElement('strong');div.textContent=title;n.textContent=display(sh.cells[key]);div.append(n);$('stats').append(div)
  }
 }
 function preview(on){
  const previewBox=$('printed');
  previewBox.replaceChildren();
  if(on){
   try{previewBox.append(reportCanvas(b[page],display))}
   catch(e){message('पूर्वदृश्य तयार झाले नाही. माहिती तपासा किंवा प्रिंट वापरा.');on=false}
  }
  $('app').dataset.proof=on?'yes':'no';
  $('proof').textContent=on?'नोंदींकडे परत':'छपाईपूर्वी पहा';
  $('proof').setAttribute('aria-pressed',String(on));
  $('zoom').hidden=!on;$('zoom').textContent='मोठे पहा';previewBox.dataset.large='no';
  $('proofname').textContent=on?at(page,page<20?'D7':'B3')+'  •  A4  •  १ पान':'';
  if(on)previewBox.scrollTo(0,0)
 }
 $('proof').onclick=()=>preview($('app').dataset.proof!=='yes');
 $('zoom').onclick=()=>{
  let large=$('printed').dataset.large!=='yes';
  $('printed').dataset.large=large?'yes':'no';$('zoom').textContent=large?'पूर्ण पान पहा':'मोठे पहा'
 };
 let batch=null;
 function resetBatch(){
  batch=null;$('applyBatch').hidden=true;$('batchView').textContent=''
 }
 function attendanceBatch(){
  const month=$('months').selectedIndex;
  if(!month)throw Error('वरच्या यादीतून एक महिना निवडा.');
  const rows=[];
  for(let y=5;y<=370;y++)if(at(3,'C'+y)===month&&at(3,'A'+y))rows.push(y);
  const lines=$('pasteData').value.replace(/\r\n?/g,'\n').replace(/[०-९]/g,d=>d.charCodeAt(0)-2406).split('\n');
  while(lines.length&&!lines.at(-1).trim())lines.pop();
  const cols=['DE','D','E'][$('pasteGroup').selectedIndex],dated=$('pasteDates').checked;
  const data={},seen=new Set(),view=[],totals=[0,0];let overwrite=0;
  for(let [i,line] of lines.entries()){
   if(!line.trim())continue;
   const values=line.split('\t').map(v=>v.trim());
   const fail=t=>{throw Error('ओळ '+(i+1)+' — '+t)};
   if(values.length!==cols.length+Number(dated))fail('निवडलेल्या पर्यायानुसार Excel मधील स्तंभ कॉपी करा.');
   let day=i+1;
   if(dated){
    const d=values.shift(),parts=d.split(/[.\/-]/);
    if(/^\d{1,2}$/.test(d))day=+d;
    else if(parts.length===3&&parts.every(p=>/^\d+$/.test(p))){
     const [dd,mm,yy]=parts[0].length===4?parts.reverse():parts;day=+dd;
     if(!rows[day-1]||iso(at(3,'A'+rows[day-1]))!==[yy.length===2?'20'+yy:yy,mm.padStart(2,'0'),dd.padStart(2,'0')].join('-'))fail('तारीख निवडलेल्या महिन्यातील असावी.')
    }else fail('पहिल्या स्तंभात दिनांक किंवा दिवस क्रमांक हवा.')
   }
   const y=rows[day-1];if(!y||seen.has(day))fail('दिवस चुकीचा किंवा दुबार आहे.');seen.add(day);
   const pair=['—','—'];
   for(let [j,v] of values.entries()){
    if(!v)continue;
    if(!/^\d+$/.test(v)||!Number.isSafeInteger(+v))fail('उपस्थिती पूर्ण अंकात भरा. सुट्टीसाठी ० वापरा.');
    const col=cols[j],k=col+y,old=at(3,k),idx=col==='D'?0:1;
    if(old!=null&&old!==''&&old!==+v){overwrite++;pair[idx]=old+' → '+v}else pair[idx]=v;
    totals[idx]+=+v;data['3_'+k]=+v
   }
   if(values.some(Boolean))view.push(String(day).padStart(2,'0')+'     '+pair.join('     |     '))
  }
  if(!Object.keys(data).length)throw Error('Excel मधून शीर्षक व एकूण ओळ वगळून उपस्थिती पेस्ट करा.');
  return {data,overwrite,text:monthList()[month-1]+' • '+view.length+' दिवस • बदलणाऱ्या जुन्या नोंदी '+overwrite+'\nदिनांक     इ.१–५  |  इ.६–८\n'+view.join('\n')+'\nपेस्ट केलेली बेरीज  '+totals.join('  |  ')}
 }
 $('pasteData').oninput=$('pasteDates').onchange=$('pasteGroup').onchange=resetBatch;
 $('checkBatch').onclick=()=>{
  resetBatch();
  try{batch=attendanceBatch();$('batchView').textContent=batch.text;$('applyBatch').hidden=false}
  catch(e){$('batchView').textContent=e.message}
 };
 $('applyBatch').onclick=()=>{
  if(!batch||page!==3)return;
  try{
   const next=attendanceBatch();
   if(JSON.stringify(next)!==JSON.stringify(batch)){resetBatch();$('batchView').textContent='नोंदी बदलल्या आहेत. पुन्हा तपासा.';return}
   if(next.overwrite&&!confirm(next.overwrite+' जुन्या नोंदी बदलतील. पुढे जायचे का?'))return;
   update(next.data);save();$('pasteData').value='';show(3,true);
   $('batchView').textContent='उपस्थिती तक्त्यात भरली. जतन स्थिती वर पहा.'
  }catch(e){resetBatch();$('batchView').textContent=e.message}
 };
 const indiaToday=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 const firstDay=serial('2026-04-01'),lastDay=serial('2027-03-31');
 let day='',daily=true;
 const dayTools=document.createElement('div');
 dayTools.style.cssText='display:flex;flex-wrap:wrap;align-items:center;gap:8px;flex-basis:100%';
 $('sheetbar').append(dayTools);
 function dayButton(text,action,selected=false){
  const btn=document.createElement('button');btn.type='button';btn.textContent=text;btn.onclick=action;
  if(selected)btn.className='primary';
  dayTools.append(btn);return btn
 }
 function pickDay(value){
  const n=serial(value);
  day=n>=firstDay&&n<=lastDay?value:'';
  daily=true;show(3,true)
 }
 function attendanceTools(){
  dayTools.replaceChildren();
  const today=indiaToday(),n=day?serial(day):NaN;
  dayButton('आज',()=>pickDay(indiaToday()),daily&&day===today);
  dayButton('‹ मागील दिवस',()=>pickDay(iso(n-1))).disabled=!(n>firstDay);
  const date=document.createElement('input');date.type='date';date.min=iso(firstDay);date.max=iso(lastDay);date.value=day;
  date.setAttribute('aria-label','उपस्थितीचा दिनांक');date.style.cssText='padding:9px;font:inherit;max-width:100%;border:1px solid #8eaeab;border-radius:8px';
  date.onchange=()=>{if(date.value&&date.validity.valid)pickDay(date.value);else date.value=day};
  dayTools.append(date);
  dayButton('पुढील दिवस ›',()=>pickDay(iso(n+1))).disabled=!(n<lastDay);
  if(!daily)dayButton('एक दिवस',()=>pickDay(day||today));
  dayButton('पूर्ण महिना / Excel पेस्ट',()=>{
   $('months').selectedIndex=day?((+day.slice(5,7)+8)%12)+1:1;daily=false;show(3,true)
  },!daily&&$('months').selectedIndex>0);
  dayButton('संपूर्ण वर्ष',()=>{$('months').selectedIndex=0;daily=false;show(3,true)},!daily&&!$('months').selectedIndex)
 }
 function dayCard(){
  const pane=$('pane'),card=document.createElement('div');
  pane.stopGrid?.();pane.stopGrid=null;pane.replaceChildren(card);pane.scrollTo(0,0);
  card.style.cssText='padding:16px;display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,225px),1fr));gap:16px';
  const y=day?Object.values(b[3].cells).find(c=>c.x===1&&c.y>=5&&value(c)===serial(day))?.y:null;
  if(!y){card.textContent='हा दिनांक २०२६–२७ या वर्षात नाही. १ एप्रिल २०२६ ते ३१ मार्च २०२७ मधील दिनांक निवडा.';refresh();return}
  const heading=document.createElement('strong');
  heading.style.cssText='grid-column:1/-1;color:#075b53;font-size:19px';
  heading.textContent='उपस्थिती • '+new Intl.DateTimeFormat('mr-IN',{dateStyle:'full',timeZone:'Asia/Kolkata'}).format(new Date(day));
  card.append(heading);
  for(const [key,label] of [['D','इ. १ ते ५ • उपस्थिती'],['E','इ. ६ ते ८ • उपस्थिती'],['F','मेनू बदल / सुट्टी (ऐच्छिक)'],['G','शेरा / सुट्टीचे कारण (ऐच्छिक)']]){
   const box=document.createElement('label'),caption=document.createElement('div');
   caption.textContent=label;box.append(caption);control(box,b[3].cells[key+y]);
   const el=box.children[1];el.setAttribute('aria-label',label);
   el.style.cssText='width:100%;box-sizing:border-box;background:#fff8da;border:1px solid #d7bc61;padding:11px;border-radius:8px;margin-top:6px;font-size:17px';
   if(key==='D'||key==='E')el.inputMode='numeric';
   card.append(box)
  }
  const menu=document.createElement('div'),out=document.createElement('strong');
  menu.style.gridColumn='1/-1';menu.textContent='त्या दिवसाचा मेनू • ';out.dataset.output='H'+y;menu.append(out);card.append(menu);
  const done=document.createElement('button');done.textContent='नोंद पूर्ण';done.className='primary';done.onclick=()=>{if(!pending&&!failed)message('नोंद पूर्ण. बदल आपोआप जतन होतात.')};card.append(done);
  $('paper').textContent='@page{size:A4 portrait;margin:12mm}@media print{#pane input,#pane select,#pane button{display:none!important}}';
  refresh()
 }
 function show(i,keepAttendance=false){
  if(i===3&&!keepAttendance){
   const t=indiaToday();day=serial(t)>=firstDay&&serial(t)<=lastDay?t:'';daily=true
  }
  dayTools.hidden=i!==3;
  const help=$('sheetbar').querySelector('small');if(help)help.hidden=i===3;
  if(i===3)attendanceTools();
  resetBatch();$('bulk').hidden=i!==3||daily||!$('months').selectedIndex;

  if(i!==3)$('pasteData').value='';

  preview(false);$('proofbar').hidden=i<18;
  $('app').dataset.home=i===0?'yes':'no';$('app').dataset.grid='no';
  $('sheetToggle').textContent='मूळ तक्ता दाखवा';
  for(const el of document.querySelectorAll('nav [data-to]'))el.setAttribute('aria-pressed',String(+el.dataset.to===i));
  page=i;$('pdf').hidden=i<18;let sh=b[i],w=sh.width,tab=document.createElement('table'),month=[3,8,9].includes(i);
  $('months').hidden=!month;$('title').textContent=sh.name;$('sheets').selectedIndex=i;
  if(i===3&&daily){$('title').textContent=day===indiaToday()?'आजची उपस्थिती भरा':'निवडलेल्या दिवसाची उपस्थिती';$('months').hidden=true;dayCard();return}
  let cg=document.createElement('colgroup'),size=0;
  for(let x=i===0?2:1;x<=w;x++){
   let col=document.createElement('col'),width=i===2&&x===1?310:i===2&&x===2?300:i===3&&x>=6?215:i===5&&x>=4?210:i===7&&x===2?250:w<=5?220:x===1?135:w>14?100:125;
   col.style.width=width+'px';size+=width;cg.append(col)
  }
  tab.append(cg);tab.style.minWidth=size+'px';
  let head=[3,8,9].includes(i)?4:[4,5].includes(i)?5:0;
  for(let y=1;y<=sh.nr;y++){
   if(sh.hiddenRows.has(y)||(y>=35&&y<=37&&formSpace(sh,1,y)))continue;
   if(month&&y>4&&$('months').selectedIndex&&at(i,'C'+y)!==$('months').selectedIndex)continue;
   let tr=tab.insertRow();tr.dataset.row=y;if(month&&y>4&&!at(i,'A'+y))tr.className='extra';if(y===head)tr.className='fixed';
   if(sh.formB&&y===48){
    const td=tr.insertCell(),box=document.createElement('div');td.colSpan=w;
    box.style.cssText='display:flex;justify-content:space-between;align-items:flex-end;padding:56px 16px 6px;font-weight:600';
    for(const text of [sh.cells.A48.v,signatureLabel(sh)]){
     const span=document.createElement('span');span.textContent=text;box.append(span)
    }
    td.append(box);continue
   }
   if(sh.formB&&(y===3||y===7)){
    const cell=tr.insertCell(),bar=document.createElement('div');
    cell.colSpan=w;cell.className='identity';cell.append(bar);
    for(const part of formIdentity(sh).slice(y===3?0:2,y===3?2:4)){
     let el=document.createElement('span');el.textContent=part;bar.append(el)
    }
    if(y===3)continue;
    const month=document.createElement('label'),caption=document.createElement('span');
    caption.textContent='महिना: ';month.append(caption);control(month,sh.cells.D7);bar.append(month);
    continue
   }
   for(let x=i===0?2:1;x<=w;x++){
    let k=letter(x)+y;if(sh.skip.has(k))continue;
    let td=tr.insertCell(),c=sh.cells[k];td.dataset.col=x;
    if(formSpace(sh,x,y)&&!['D14','D15'].includes(k)){td.className='blankSpace';td.colSpan=c?.w||1;continue}
    if(!c)continue;
    td.colSpan=Math.min(c.w||1,w-x+1);td.rowSpan=c.h||1;td.className=y===1?'lead':'f'+c.fill;
    if(month&&y===3&&x===1&&$('months').selectedIndex&&!c.f)td.textContent=display(c)+' (संपूर्ण वर्ष)';
    else if(c.edit)control(td,c);
    else if(sh.links[k]>=0){let el=document.createElement('button');el.textContent=display(c);el.onclick=()=>show(sh.links[k]);td.append(el)}
    else if(c.f)td.dataset.output=k;
    else {
     const original=String(display(c)),clean=i>=8&&typeof printedLabel==='function'?printedLabel(sh,k,original):original;
     if(clean===original)td.textContent=original;
     else{
      const hint=document.createElement('span'),label=document.createElement('span');
      hint.className='screenHint';hint.textContent=original;
      label.className='pv';label.textContent=clean;td.append(hint,label);
      if(!clean&&k==='A2')tr.className='screenHint'
     }
    }
   }
  }
  if(head&&tab.createTHead){
   const first=Array.from(tab.rows).slice(0,head);
   tab.createTHead().append(...first)
  }
  $('pane').stopGrid?.();
  $('pane').replaceChildren(tab);
  if(sh.formB&&tab.scrollWidth>size)tab.style.minWidth=(tab.scrollWidth+24)+'px';
  $('pane').scrollTo(0,0);refresh();
  if(i===4){
   $('title').textContent+=' · Excel मधून पेस्ट करण्यासाठी पहिला रकाना निवडा व Ctrl+V दाबा';
   tab.onpaste=e=>{
    const key=e.target.dataset.key,raw=e.clipboardData?.getData('text/plain');
    if(!key||!raw)return;
    e.preventDefault();
    try{
     const [x,y]=coords(key),{data,overwrite}=receiptChanges(raw,x,y,fields);
     const count=Object.keys(data).length;
     if(!count){message('नवीन माहिती नाही.');return}
     if((overwrite||count>1)&&!confirm(count+' रकाने भरले जातील. आधीच्या '+overwrite+' नोंदी बदलतील. रिकामे रकाने वगळले जातील. पुढे जायचे का?'))return;
     const pane=$('pane'),left=pane.scrollLeft,top=pane.scrollTop;
     update(data);save();show(4);
     requestAnimationFrame(()=>{pane.scrollTo(left,top);pane.querySelector('[data-key="'+key+'"]')?.focus({preventScroll:true})})
    }catch(err){alert(err.message)}
   }
  }
  attachPoshanGrid($('pane'),tab,i);
  let wide=sh.doc.querySelector('pageSetup')?.getAttribute('orientation')==='landscape'||w>12;
  $('paper').textContent='@page{size:A4 '+(wide?'landscape':'portrait')+';margin:7mm}@media print{.screenHint{display:none!important}table{font-size:'+(w>20?7:w>12?8:10)+'px}col{width:auto!important}#printed canvas{max-height:'+(wide?194:278)+'mm}}'
 }
 options($('sheets'),names);options($('months'),['संपूर्ण वर्ष',...monthList()]);
 $('months').onchange=()=>show(page,true);$('home').onclick=()=>show(0);$('sheets').onchange=e=>show(e.target.selectedIndex);
 document.querySelectorAll('[data-to]').forEach(el=>el.onclick=()=>show(+el.dataset.to));
 if($('monthlyChoice').insertAdjacentHTML){
  $('monthlyChoice').insertAdjacentHTML('afterend',`<section id="yearBox" class="dash" style="background:#fff;border:1px solid #cee1dd;border-radius:14px;padding:16px;gap:12px;margin:12px 0">
   <div style="flex:1 1 100%"><strong style="color:#075b53;font-size:18px">वार्षिक अहवाल • PDF</strong>　१ एप्रिल २०२६ ते ३१ मार्च २०२७</div>
   <label>अहवाल <select id="yearKind" style="max-width:100%"></select></label>
   <label>पासून <select id="yearFrom"></select></label><label>पर्यंत <select id="yearTo"></select></label>
   <button class="primary" id="makeYear">PDF डाउनलोड करा</button>
   <div style="flex:1 1 100%;color:#134e49" role="status" id="yearNote"></div>
  </section>`);
  const kind=$('yearKind'),from=$('yearFrom'),to=$('yearTo'),make=$('makeYear'),note=$('yearNote');
  const groups=[Array.from({length:16},(_,i)=>i+8),[18,19,20,21,22,23],[18,19],[20,21],[22,23],[8,9],[10,11,12,13,14,15,16,17]];
  const labels=['संपूर्ण संच • सर्व १६ अहवाल','सर्व ६ मासिक प्रपत्रे','प्रपत्र ब • दोन्ही गट','नोंदवही १ • दोन्ही गट','नोंदवही २ • दोन्ही गट','दैनंदिन • दोन्ही गट','आवक व वार्षिक अहवाल'];
  for(const i of [18,19,20,21,22,23,8,9,10,11,12,13,14,15,16,17]){labels.push(names[i]);groups.push([i])}
  options(kind,labels);options(from,monthList());options(to,monthList());to.selectedIndex=11;
  const chosen=()=>groups[kind.selectedIndex];
  function describe(){
   const fixed=chosen().some(i=>i>=10&&i<18);
   from.disabled=to.disabled=fixed;
   if(fixed){from.selectedIndex=0;to.selectedIndex=11}
   const count=to.selectedIndex-from.selectedIndex+1;
   make.disabled=count<1;
   const total=chosen().reduce((sum,i)=>sum+(i>=18?count:i<10?count*2:i<14?3:1),0);
   note.textContent=count<1?'शेवटचा महिना सुरुवातीच्या आधी असू शकत नाही.':total+' पाने • '+(fixed?'संपूर्ण वर्ष. महिने निवडण्यासाठी मासिक प्रपत्र किंवा दैनंदिन अहवाल निवडा.':'निवडलेल्या कालावधीतील प्रत्येक महिन्याचा अहवाल.')+' नोंद नसलेले महिनेही समाविष्ट होतील.'
  }
  kind.onchange=from.onchange=to.onchange=describe;describe();
  make.onclick=async()=>{
   if(make.disabled||$('app').inert)return;
   const first=from.selectedIndex,last=to.selectedIndex;
   let current='';
   $('app').inert=true;note.textContent='अहवाल तयार होत आहेत. हे पान उघडे ठेवा.';
   try{
    await document.fonts?.ready;
    const pages=yearPages(b,monthList(),first,last,chosen(),display,(n,total,t)=>{
     current=t;note.textContent=n+' / '+total+' • '+t
    });
    const file=await monthlyPDF(pages,display),a=document.createElement('a');
    a.href=URL.createObjectURL(file);
    a.download='PM_POSHAN_2026-27_'+kind.value.replaceAll('/','-')+'_'+from.value+'_'+to.value+'.pdf';
    a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000);
    note.textContent=pages.length+' पानांची PDF तयार झाली. डाउनलोड सुरू केले आहे.'
   }catch(e){console.error(e);note.textContent=current+' • PDF तयार झाली नाही. कमी महिने निवडून पुन्हा प्रयत्न करा.'}
   finally{$('app').inert=false}
  }
 }
 $('sixPDF').onclick=async()=>{
  if(Object.keys(monthChanges()).length)return;
  const button=$('sixPDF'),label=button.textContent;
  $('app').inert=true;button.textContent='६ पाने तयार होत आहेत…';
  try{
   const file=await monthlyPDF(b.slice(18,24),display);
   const a=document.createElement('a');a.href=URL.createObjectURL(file);
   a.download='PM_POSHAN_'+at(0,'D5')+'.pdf';a.click();
   setTimeout(()=>URL.revokeObjectURL(a.href),30000);
   return file
  }catch(e){message('एकत्रित PDF तयार झाली नाही. प्रत्येक अहवाल स्वतंत्रपणे डाउनलोड करा.')}
  finally{button.textContent=label;$('app').inert=false}
 };
 $('pdf').onclick=async()=>{
  $('app').inert=true;
  try{
   const sh=b[page],month=at(page,page<20?'D7':'B3');
   const file=await monthlyPDF(sh,display);
   let a=document.createElement('a');a.href=URL.createObjectURL(file);a.download=sh.name+' '+month+'.pdf';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
   return file
  }catch(e){console.error(e);message('PDF तयार झाली नाही. प्रिंट / PDF वापरा.')}
  finally{$('app').inert=false}
 };
 options($('period'),monthList());
 $('period').onchange=()=>{
  const input=$('pane').querySelector('[data-key="D5"]');
  input.value=$('period').value;input.onchange();$('period').value=at(0,'D5')
 };
 $('sheetToggle').onclick=()=>{
  let visible=$('app').dataset.grid!=='yes';
  $('app').dataset.grid=visible?'yes':'no';
  $('sheetToggle').textContent=visible?'मूळ तक्ता लपवा':'मूळ तक्ता दाखवा'
 };
 window.onbeforeprint=()=>{
  if($('app').dataset.proof==='yes')return;
  $('printed').replaceChildren();
  if(page>=18)try{$('printed').append(reportCanvas(b[page],display))}catch(e){console.warn(e)}
 };
 window.onafterprint=()=>{if($('app').dataset.proof!=='yes')$('printed').replaceChildren()};
 $('print').onclick=()=>window.print();
 $('export').onclick=async e=>{
  if(Object.keys(monthChanges()).length&&!confirm('काही अहवालांचा महिना मुख्य पटलापेक्षा वेगळा आहे. सध्याच्या निवडीनुसार डाउनलोड करायचे का? एकच महिना हवा असल्यास रद्द करून मुख्य पटलावर सहा अहवालांना महिना लागू करा.'))return;
  let el=e.target;el.disabled=true;$('app').inert=true;
  try{let a=document.createElement('a');a.href=URL.createObjectURL(await exportReports(b));a.download='PM_POSHAN_Reports_2026-27.xlsx';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)}
  catch{message('Excel तयार झाले नाही. अद्ययावत Chrome वापरा.')}
  finally{el.disabled=false;$('app').inert=false}
 };
 $('import').onchange=async e=>{
  const file=e.target.files[0];e.target.value='';if(!file)return;
  try{
   $('app').inert=true;
   if(file.size>5000000)throw Error();
   let src=await readBook(await file.arrayBuffer(),true),data={};
   if(src.some((h,i)=>h.name!==names[i]||!h.nr)||src[2].cells.B10.v!==46113)throw Error();
   for(let k of fields.keys()){let [s,a]=k.split('_');data[k]=src[s].cells[a]?.v??null}
   if(![0,18,19,20,21,22,23].every(i=>monthList().includes(data[i+'_'+(i===0?'D5':i<20?'D7':'B3')]))||!(data['2_B14']>0))throw Error('settings');
   if(!confirm('सध्याच्या २४ शीट्समधील नोंदी या Excel मधील माहितीसह बदलायच्या का? जुन्या नोंदी अहवालातून परत मिळणार नाहीत.'))return;
   update(data);save();show(page)
  }catch(err){console.error(err);message('आयात झाली नाही. २०२६-२७ ची मूळ Dashboard फाईल निवडा.')}finally{$('app').inert=false}
 };
 $('checkBrowser').onclick=async()=>{
  const button=$('checkBrowser'),out=$('checkResults');
  button.disabled=true;out.hidden=false;
  const lines=[],log=line=>{lines.push(line);out.textContent=lines.join('\n')};
  let stage='नमुना उघडणे';
  const verify=ok=>{if(!ok)throw Error(stage)};
  log('काल्पनिक नोंदींवर तपासणी सुरू आहे…');
  try{
   await new Promise(r=>setTimeout(r,40));
   const sample=await readBook(buf);
   verify(sample.length===24&&sample.reduce((n,s)=>n+s.fs.length,0)===39189);
   log('✓ २४ शीट्स व ३९,१८९ सूत्रे');
   stage='उपस्थिती व गणना';
   sample[2].cells.B3.v='चाचणी शाळा';sample[2].cells.B9.v='अ. ब. पाटील';
   sample[3].cells.D5.v=71;sample[3].cells.E5.v=38;
   for(let i=18;i<24;i++)sample[i].cells[i<20?'D7':'B3'].v='एप्रिल 2026';
   sample.calc();
   verify(sample[8].cells.L5.val===7.1&&sample[9].cells.L5.val===5.7&&sample[18].cells.D9.val===71&&sample[19].cells.D9.val===38);
   log('✓ दोन्ही गटांची उपस्थिती व तांदळाची गणना');
   stage='PDF तयार करणे';
   for(let i=8;i<24;i++){
    const sh=sample[i];sh.skip=b[i].skip;
    for(const c of Object.values(sh.cells)){
     const ref=b[i].cells[c.key];c.w=ref.w;c.h=ref.h
    }
    if(i<18)continue;
    const pdf=await monthlyPDF(sh,display);
    verify(pdf.size>30000&&await pdf.slice(0,5).text()==='%PDF-');
    await new Promise(r=>setTimeout(r,15))
   }
   log('✓ सहा मासिक PDF तयार झाल्या');
   stage='Excel अहवाल तपासणी';
   const file=await exportReports(sample),copy=await unzip(await file.arrayBuffer());
   const reports=[...copy.keys()].filter(k=>k.startsWith('xl/worksheets/'));
   verify(reports.length===16&&reports.every(k=>!/<f[ >]/.test(decoder.decode(copy.get(k)))));
   log('✓ Excel मध्ये फक्त १६ अहवाल, सूत्रे नाहीत');
  }catch(e){log('✗ तपासणी थांबली — '+stage)}
  try{
   const k='pm-check-'+Date.now()+'-'+Math.random();
   localStorage.setItem(k,'test');
   try{verify(localStorage.getItem(k)==='test')}finally{localStorage.removeItem(k)}
   log('✓ ब्राउझरमध्ये तात्पुरती नोंद जतन करून वाचली')
  }catch{log('✗ स्थानिक जतन उपलब्ध नाही. अहवाल स्वतंत्रपणे जतन करा.')}
  lines[0]='ब्राउझर तपासणी • काल्पनिक नोंदी';
  log('ऑनलाइन खाते आणि प्रत्यक्ष छपाई या चाचणीत समाविष्ट नाहीत.');
  button.disabled=false
 };
 $('app').hidden=false;show(0);message('गणना तयार आहे. नवीन नोंदींसाठी सेटिंग उघडा किंवा भरलेली Dashboard फाईल आयात करा.')
}

// Screen-only grid layout. Printed sheets keep their original dimensions.
function poshanGridPlan(i){
 const headers=[[ ],[],[],[4],[5],[5],[4,12,22,32,42],[5,29,53,77],[4],[4],[5,28,51],[5,28,51],[5],[5],[5],[5],[4],[4],[17,42],[17,42],[4],[4],[4],[4]];
 const keys=[[ ],[],[1],[1,2],[1,2],[1,2],[1],[1,2],[1,2],[1,2],[1,2],[1,2],[1,2,3],[1,2,3],[1,2],[1,2],[1,2],[1,2],[1,2],[1,2],[1,2],[1,2],[1],[1]];
 return {heads:headers[i],keys:keys[i],primary:[4,5,7,10,11,12,13,14,15,16,17,18,19].includes(i)?2:1}
}
function poshanPins(plan,widths,viewport){
 const room=Math.min(viewport*.52,viewport-138);
 let cols=plan.keys.slice();
 while(cols.length>1&&cols.reduce((n,x)=>n+widths[x-1],0)>room){
  if(cols.at(-1)!==plan.primary)cols.pop();else cols.shift()
 }
 return widths[plan.primary-1]<=room?cols:[]
}
function attachPoshanGrid(pane,tab,i){
 if(!tab.rows||!document.head||i<2)return;
 if(!document.getElementById('poshan-screen-grid')){
  const style=document.createElement('style');style.id='poshan-screen-grid';style.media='screen';
  style.textContent=`
  #pane{isolation:isolate;scroll-padding:var(--grid-top,0px) 6px 8px var(--grid-left,0px);max-height:72dvh}
  #pane table.autoGrid{width:var(--grid-width)!important;min-width:100%!important}
  #pane .autoGrid col{width:var(--cell-width)!important}
  #pane .autoGrid td{vertical-align:middle;line-height:1.4;overflow-wrap:anywhere;white-space:pre-wrap;padding-inline:4px}
  #pane .autoGrid tr.fixed td{position:static}
  #pane .autoGrid tr[data-heading]{position:sticky;top:0;z-index:4}
  #pane .autoGrid tr[data-heading][data-past]{position:static}
  #pane .autoGrid tr[data-heading] td{background:#103f49!important;color:#fff;font-weight:650}
  #pane .autoGrid td[data-pin]{position:sticky!important;left:var(--pin);z-index:2;background:#eaf5f3!important;color:#143f45;box-shadow:inset -1px 0 #a7c8c5}
  #pane .autoGrid tr:not([data-heading]):focus-within td:not(.blankSpace),
  #pane .autoGrid tr:not([data-heading]):hover td:not(.blankSpace){background:#dff3f2!important;color:#143f45}
  #pane .autoGrid td:focus-within{outline:2px solid #067969;outline-offset:-2px}
  #pane .autoGrid input,#pane .autoGrid select{font:inherit;min-width:0;width:100%;box-sizing:border-box;padding-inline:4px}
  #pane .autoGrid input:focus,#pane .autoGrid select:focus{background:#fff8d8;outline:2px solid #067969}
  @media(max-width:650px){#pane .autoGrid input,#pane .autoGrid select{font-size:16px}}
  .stockScroll td:first-child,.stockScroll th:first-child,#balance th:first-child{position:sticky;left:0;z-index:1}
  .stockScroll td:first-child{background:white}.stockScroll th:first-child{z-index:3}
  `;
  document.head.append(style)
 }
 const plan=poshanGridPlan(i),cols=Array.from(tab.querySelectorAll('col')),rows=Array.from(tab.rows);
 const ctx=document.createElement('canvas').getContext('2d');
 if(!ctx||!cols.length)return;
 tab.classList.add('autoGrid');
 const heads=rows.filter(r=>plan.heads.includes(+r.dataset.row));
 heads.forEach(r=>r.dataset.heading='1');
 let frame,prevWidth=0,positions=[];
 function trackHeader(){
  const y=pane.scrollTop;
  let current=0;
  while(current+1<positions.length&&positions[current+1]<=y+1)current++;
  heads.forEach((row,j)=>row.toggleAttribute('data-past',j<current))
 }
 function reveal(){
  const input=document.activeElement;
  if(!tab.contains(input))return;
  const cell=input.closest('td');if(!cell)return;
  const box=pane.getBoundingClientRect(),rect=cell.getBoundingClientRect();
  const top=box.top+parseFloat(pane.style.getPropertyValue('--grid-top')||0);
  const left=box.left+parseFloat(pane.style.getPropertyValue('--grid-left')||0);
  if(rect.top<top)pane.scrollTop+=rect.top-top-3;
  else if(rect.bottom>box.top+pane.clientHeight)pane.scrollTop+=rect.bottom-box.top-pane.clientHeight+3;
  if(!cell.hasAttribute('data-pin')){
   if(rect.left<left)pane.scrollLeft+=rect.left-left-4;
   else if(rect.right>box.left+pane.clientWidth)pane.scrollLeft+=rect.right-box.left-pane.clientWidth+4
  }
 }
 function fit(){
  if(!tab.isConnected||!pane.clientWidth)return;
  const viewport=prevWidth=pane.clientWidth,metrics=new Map();
  ctx.font='600 '+(viewport<650?16:15)+'px '+getComputedStyle(tab).fontFamily;
  function measure(text){
   if(!metrics.has(text))metrics.set(text,Math.ceil(Math.max(...text.split('\n').map(t=>ctx.measureText(t).width))));
   return metrics.get(text)
  }
  const widths=cols.map(()=>48),pins=[];
  for(const row of rows){
   const y=+row.dataset.row,header=row.hasAttribute('data-heading');
   for(const td of row.cells){
    const x=+td.dataset.col;
    if(!x||td.colSpan!==1)continue;
    if(plan.keys.includes(x)&&y>=(plan.heads[0]||2))pins.push(td);
    if(y<2||td.classList.contains('blankSpace'))continue;
    const field=td.querySelector('input,select');
    const value=field?field.value:td.textContent.trim();
    let need=measure(value)+22;
    if(header){
     const longest=Math.max(...value.split(/\s+/).map(measure));
     need=Math.min(170,Math.max(longest+18,Math.ceil(need*.55),52))
    }
    else if(field){
     if(field.type==='date')need=176;
     else if(field.tagName==='SELECT')need=Math.max(105,need+34);
     else need=Math.max(field.inputMode==='decimal'?72:105,need+14)
    }else need=Math.min(need,235);
    widths[x-1]=Math.max(widths[x-1],Math.min(need,Math.max(150,Math.min(440,viewport*.65))))
   }
  }
  const k=plan.primary-1;
  if([4,5].includes(i)&&viewport<450)widths[k]=Math.min(168,widths[k]);
  if(![4,5].includes(i))widths[k]=Math.min(widths[k],Math.max(112,Math.floor(viewport*.4)));
  if([4,5].includes(i)&&viewport<400)widths[0]=64;
  if(i===2)widths[1]=Math.max(widths[1],Math.min(340,viewport*.58));
  const sum=widths.reduce((a,b)=>a+b,0);
  const spare=Math.max(0,viewport-sum)/widths.length;
  widths.forEach((w,j)=>{widths[j]+=spare;cols[j].style.setProperty('--cell-width',widths[j]+'px')});
  tab.style.setProperty('--grid-width',Math.max(sum,viewport)+'px');
  let frozen=poshanPins(plan,widths,viewport);
  if(!frozen.length&&[4,5].includes(i))frozen=[1];
  const offsets=new Map();let left=0;
  for(const x of frozen){offsets.set(x,left);left+=widths[x-1]}
  for(const td of pins){
   const x=+td.dataset.col;
   if(offsets.has(x)){td.dataset.pin='1';td.style.setProperty('--pin',offsets.get(x)+'px')}
   else td.removeAttribute('data-pin')
  }
  pane.style.setProperty('--grid-left',left+'px');
  if(heads.length>1){
   for(const h of heads)h.setAttribute('data-past','');
   const origin=pane.getBoundingClientRect().top+pane.clientTop;
   positions=heads.map(h=>h.getBoundingClientRect().top-origin+pane.scrollTop);
   trackHeader()
  }
  pane.style.setProperty('--grid-top',Math.max(0,...heads.map(h=>h.offsetHeight))+'px');
  reveal()
 }
 function schedule(){cancelAnimationFrame(frame);frame=requestAnimationFrame(fit)}
 tab.addEventListener('focusin',()=>requestAnimationFrame(reveal));
 tab.addEventListener('change',schedule);
 tab.addEventListener('input',e=>{
  if(e.target.scrollWidth>e.target.clientWidth)schedule()
 });
 if(heads.length>1)pane.addEventListener('scroll',trackHeader,{passive:true});
 let observer;
 pane.stopGrid=()=>{pane.removeEventListener('scroll',trackHeader);observer?.disconnect();cancelAnimationFrame(frame)};
 if(typeof ResizeObserver!=='undefined'){
  observer=new ResizeObserver(()=>{if(pane.clientWidth!==prevWidth)schedule()});
  observer.observe(pane)
 }
 schedule();
 document.fonts?.ready.then(()=>{if(tab.isConnected)schedule()})
}

function receiptChanges(raw,x,y,fields){
 const data={},digits=s=>s.replace(/[०-९]/g,d=>d.charCodeAt(0)-2406);
 let overwrite=0;
 const lines=raw.replace(/\r\n?/g,'\n').replace(/\n$/,'').split('\n');
 if(lines.length>1000||raw.length>200000)throw Error('कमी ओळी निवडा.');
 lines.forEach((line,j)=>line.split('\t').forEach((s,k)=>{
  s=s.trim();if(!s)return;
  const col=x+k,key='4_'+letter(col)+(y+j),cell=fields.get(key);
  const fail=()=>{throw Error('रकाना '+key.slice(2)+' तपासा. कोणतीही नोंद बदलली नाही.')};
  if(!cell||col<2||col>26||s.length>250||s.startsWith('='))fail();
  let n=digits(s);
  if(col===2){
   const m=n.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{2}|\d{4})$/);
   if(m)n=(m[3].length===2?'20':'')+m[3]+'-'+m[2].padStart(2,'0')+'-'+m[1].padStart(2,'0');
   const v=/^\d{5}$/.test(n)?+n:serial(n);
   if(!(v>=serial('2026-04-01')&&v<=serial('2027-03-31'))||(!/^\d{5}$/.test(n)&&iso(v)!==n))fail();
   n=v
  }else if(col===5){
   n=n.replace(/\s|इयत्ता|इ\.?/g,'').replace(/ते|–/g,'-');
   n=({'1-5':'इ.१-५','6-8':'इ.६-८'})[n];if(!n)fail()
  }else if([3,4,26].includes(col))n=s;
  else{
   if(n==='-'||n==='—')return;
   if(!/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$|^\.\d+$/.test(n))fail();
   n=Number(n.replace(/,/g,''));if(!Number.isFinite(n))fail()
  }
  if(String(cell.v)===String(n)&&cell.v!=null)return;
  if(cell.v!=null&&cell.v!=='')overwrite++;
  data[key]=n
 }));
 return {data,overwrite}
}
function annualTable(sh,rows,header,subtitle,display,columns){
 const cv=document.createElement('canvas');cv.width=2526;cv.height=1785;
 const ctx=cv.getContext('2d');ctx.scale(3,3);ctx.fillStyle='white';ctx.fillRect(0,0,842,595);
 ctx.textAlign='center';ctx.textBaseline='middle';ctx.strokeStyle='#526572';ctx.lineWidth=.45;
 const font=(n,b)=>ctx.font=(b?'bold ':'')+n+'px "Noto Sans Devanagari","Nirmala UI",Mangal,sans-serif';
 const val=(x,y)=>String(display(sh.cells[letter(x)+y]||{})??'').trim();
 ctx.fillStyle='#122b36';font(13,true);ctx.fillText(val(1,1)||sh.name,421,24,808);
 font(10,false);ctx.fillText(subtitle,421,44,808);
 const xs=columns||Array.from({length:sh.width},(_,k)=>k+1);
 const weights=xs.map(x=>sh.width===29?(x===1?1.7:x===8?2.6:1):x===1?.62:x===2?2.45:x===3&&sh.width===23?2.6:1);
 const unit=810/weights.reduce((a,b)=>a+b),rh=Math.min(29,462/rows.length);
 function draw(y,top,h,head){
  let left=16;
  for(let j=0;j<xs.length;j++){
   const x=xs[j],v=sh.width===29&&x===1&&y===3?'वार्षिक एकूण':val(x,y),w=unit*weights[j];
   const full=x===1&&(sh.cells['A'+y]?.w>=sh.width||v.length>12&&xs.slice(1).every(k=>!val(k,y)));
   const width=full?810:w;
   ctx.fillStyle=head?'#e4eff2':(y%2?'#f5f8fa':'#fff');ctx.fillRect(left,top,width,h);ctx.strokeRect(left,top,width,h);
   if(v){
    ctx.fillStyle='#101820';const size=head?8:Math.min(10,h*.58);font(size,head);
    let lines=[''];
    for(const word of v.split(/\s+/)){
     let s=(lines.at(-1)+' '+word).trim();
     if(lines.at(-1)&&ctx.measureText(s).width>width-4&&lines.length<Math.floor((h-1)/(size*1.32)))lines.push(word);
     else lines[lines.length-1]=s
    }
    lines.forEach((s,k)=>ctx.fillText(s,left+width/2,top+h/2+(k-(lines.length-1)/2)*size*1.32,width-4))
   }
   if(full)break;
   left+=width
  }
 }
 draw(header,58,46,true);
 rows.forEach((r,k)=>draw(r,104+k*rh,rh,false));
 return cv
}
function yearPages(source,months,first,last,chosen,display,progress){
 if(first<0||last>=12||last<first||!chosen.length)throw Error('निवड तपासा');
 const book=source.map(s=>{
  const cells=Object.fromEntries(Object.entries(s.cells).map(([k,c])=>[k,{...c}]));
  return {...s,cells,fs:s.fs.map(c=>cells[c.key])}
 });
 const calc=calculator(book),pages=[];
 const seq=(a,b)=>Array.from({length:b-a+1},(_,i)=>a+i);
 const add=(title,render)=>{const n=pages.length+1;pages.push(()=>{progress(n,pages.length,title);return render()})};
 let active=-1;
 function setMonth(m){
  if(active===m)return;
  book[0].cells.D5.v=months[m];
  for(let i=18;i<24;i++)book[i].cells[i<20?'D7':'B3'].v=months[m];
  calc();active=m
 }
 const school=String(book[2].cells.B3.v||'');
 for(let m=first;m<=last;m++)for(const i of chosen.filter(i=>i>=18)){
  add(months[m]+' • '+book[i].name,()=>{setMonth(m);return reportCanvas(book[i],display,3)})
 }
 for(const i of chosen.filter(i=>i<18)){
  const sh=book[i],name=sh.name;
  if(i<10){
   for(let m=first;m<=last;m++){
    const rows=seq(5,370).filter(y=>sh.cells['C'+y]?.val===m+1&&sh.cells['A'+y]?.val);
    if(!rows.length)throw Error('दिनांक तपासा');
    if(m===11&&first===0)rows.push(3);
    for(const part of [1,2])add(name+' • '+months[m],()=>annualTable(sh,rows,4,school+' • '+months[m]+' • भाग '+part+'/२',display,part===1?seq(1,15):[1,2,4,...seq(16,29)]))
   }
  }else{
   const groups=i<12?[5,28,51].map(h=>[h,seq(h+1,h+20),sh.cells['A'+(h-1)].v]):i<14?[6,30,54].map(y=>[5,seq(y,y+23),months[(y-6)/6]+' – '+months[(y-6)/6+3]]):[[i<16?5:4,seq(i<16?6:5,sh.height),'']];
   for(const [h,rows,label] of groups)add(name,()=>annualTable(sh,rows,h,(i<12?school:display(sh.cells.A2))+' • २०२६–२७ '+(label||''),display))
  }
 }
 return pages
}
