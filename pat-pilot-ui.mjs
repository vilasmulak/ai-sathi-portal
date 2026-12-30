import {createProjectionReader} from './pat-pilot-reader.mjs';
import {createPortalAccess,firebaseServerReader} from './pat-pilot-access.mjs';
import {metrics,buildReport} from './pat-pilot-report.mjs';
import {buildWorkbook} from './pat-pilot-workbook.mjs';
const $=id=>document.getElementById(id);
const el=(tag,value='',cls='')=>{const e=document.createElement(tag);e.textContent=value;if(cls)e.className=cls;return e};
const showStatus=s=>{$('status').textContent=s};
const fmt=v=>v===null||v===undefined||v===''?'—':String(v);
const messages={'login-required':'AI साथीच्या विद्यमान खात्याने लॉगिन करा. स्वतंत्र PAT OTP आवश्यक नाही.','verification-required':'ई-मेल पडताळणी पूर्ण करा.','pilot-closed':'खासगी चाचणी अद्याप सुरू झालेली नाही किंवा तिची मुदत संपली आहे.','pilot-closed-or-unavailable':'खासगी प्रवेश बंद आहे किंवा परवानगी उपलब्ध नाही.','public-not-closed':'सुरक्षा कारणास्तव ही खासगी चाचणी थांबवली आहे.','not-linked':'या खात्यासाठी शाळा उपलब्ध नाही.','not-lifetime':'या चाचणीसाठी आजीवन सदस्यत्व आवश्यक आहे.','unavailable':'माहितीची सुरक्षित पडताळणी पूर्ण झाली नाही. कोणताही डेटा दर्शवलेला नाही.','session-changed':'खाते किंवा सत्र बदलले; पुन्हा तपासा.'};
export function mountPilot({auth,sdk,db}){
 const reader=createProjectionReader({auth,sdk,db}),gate=createPortalAccess({auth,readFromServer:firebaseServerReader(sdk,db)});
 let data=null,report=null,serial=0,timer=null,busy=false,expires=0,closed=false;
 const buttons=()=>{const signed=!!auth.currentUser;$('login').hidden=signed;$('refresh').hidden=!signed;$('logout').hidden=!signed;$('refresh').disabled=busy;$('excel').disabled=$('print').disabled=busy||!report?.students};
 function clear(){serial++;reader.invalidate();gate.invalidate();clearTimeout(timer);timer=null;data=null;report=null;expires=0;busy=false;$('work').hidden=true;for(const id of ['school','udise','metrics','grades','report-heading','table'])$(id).replaceChildren();buttons()}
 function stop(kind){clear();showStatus(messages[kind]||messages.unavailable)}
 function selection(){return {grade:Number($('grade').value),division:$('division').value,subject:$('subject').value,mode:$('mode').value,threshold:Number($('threshold').value)}}
 function render(){
  if(!data)return;
  $('threshold-label').hidden=$('mode').value!=='analysis';report=null;
  try{report=buildReport(data,selection())}catch{$('report-heading').replaceChildren(el('p','सराव मर्यादा १ ते १०० निवडा.'));$('table').replaceChildren();buttons();return}
  $('report-heading').replaceChildren(...report.titles.map(t=>el('p',t)));
  $('table').className=$('mode').value==='analysis'?'analysis':'';
  const thead=el('thead'),tr=el('tr');
  report.headers.forEach((v,i)=>{const h=el('th');h.scope='col';if(i>=report.rotateFrom&&i<report.rotateTo){h.className='vertical';h.append(el('span',v))}else h.textContent=v;tr.append(h)});thead.append(tr);
  const tbody=el('tbody');for(const row of report.rows){const r=el('tr');r.append(...row.map(v=>el('td',fmt(v))));tbody.append(r)}
  if(!report.students){const r=el('tr'),td=el('td','या इयत्ता / तुकडीत विद्यार्थी नाहीत.');td.colSpan=report.headers.length;r.append(td);tbody.replaceChildren(r)}
  $('table').replaceChildren(thead,tbody);
  for(const b of $('grades').querySelectorAll('button'))b.classList.toggle('selected',b.dataset.grade===$('grade').value);
  buttons();
 }
 function display(){
  $('school').textContent=data.school.name;$('udise').textContent='UDISE: '+data.school.udise;
  const m=metrics(data);
  $('metrics').replaceChildren(...[['विद्यार्थी (इ. २–८)',m.total.students],['पूर्ण विषय नोंदी',m.total.complete],['अनुपस्थित विषय नोंदी',m.total.absent],['बाकी / अपूर्ण विषय नोंदी',m.total.pending]].map(([l,v])=>{const a=el('div','','metric');a.append(el('small',l),el('strong',String(v)));return a}));
  $('grades').replaceChildren(...m.grades.map(r=>{const b=el('button');b.type='button';b.dataset.grade=r.grade;b.append(el('span','इयत्ता '+r.grade),el('strong',String(r.students)));b.onclick=()=>{$('grade').value=String(r.grade);render();$('report').scrollIntoView({block:'start',behavior:'smooth'})};return b}));
  $('work').hidden=false;render();
 }
 function schedule(){
  clearTimeout(timer);if(!data)return;
  const ms=Math.min(60_000,expires-Date.now());
  if(ms<=0){stop('pilot-closed');return}
  timer=setTimeout(async()=>{
   const stamp=serial;if(!data||document.visibilityState!=='visible')return clear();
   const access=await gate.check();if(stamp!==serial)return;
   if(!access.active){stop(access.kind);return}expires=access.expiresAt;schedule();
  },ms);
 }
 async function load(){
  if(closed)return;
  clear();const stamp=serial,u=auth.currentUser;
  if(document.visibilityState==='hidden')return;
  if(!u){stop('login-required');return}
  if(u.emailVerified!==true){stop('verification-required');return}
  busy=true;buttons();showStatus('Firebase मधील सुरक्षित नोंदी पडताळल्या जात आहेत…');
  const r=await reader.load();if(stamp!==serial||auth.currentUser!==u)return;
  busy=false;
  if(!r.data){stop(r.kind);return}
  data=r.data;expires=r.expiresAt;
  showStatus('खासगी वाचन चाचणी सक्रिय. विद्यार्थी व मूळ गुणनोंद बदलण्याची परवानगी नाही.');
  display();schedule();
 }
 async function action(kind){
  if(busy||!data||!report?.students)return;
  busy=true;buttons();const stamp=serial,snapshot=report;
  // Re-check server authorization before permitting a local export/print.
  const a=await gate.check();
  if(stamp!==serial)return;
  if(!a.active){stop(a.kind);return}
  if(report!==snapshot){busy=false;buttons();return}
  expires=a.expiresAt;busy=false;buttons();schedule();
  if(!data)return;
  if(kind==='print'){window.print();return}
  const blob=buildWorkbook({...snapshot,rows:[snapshot.headers,...snapshot.rows]});
  const url=URL.createObjectURL(blob),link=el('a');link.href=url;link.download=snapshot.filename+'.xlsx';document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1500);
 }
 $('grade').replaceChildren(...Array.from({length:7},(_,i)=>{const o=el('option',String(i+2));o.value=String(i+2);return o}));
 for(const id of ['grade','division','subject','mode','threshold'])$(id).onchange=render;
 $('login').onclick=()=>{location.href='login.html?next=pat-pilot.html'};
 $('refresh').onclick=()=>void load();
 $('logout').onclick=async()=>{clear();showStatus('सत्र बंद केले जात आहे…');try{await sdk.signOut(auth);location.replace('education.html')}catch{showStatus('सत्र बंद करता आले नाही. पुन्हा प्रयत्न करा.')}};
 $('excel').onclick=()=>void action('excel');$('print').onclick=()=>void action('print');
 const unsub=sdk.onIdTokenChanged(auth,()=>void load(),()=>stop('unavailable'));
 window.addEventListener('pagehide',clear);
 window.addEventListener('pageshow',e=>{if(e.persisted)void load()});
 document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')clear();else void load()});
 buttons();
 return {dispose(){closed=true;unsub?.();clear()}};
}
