import {createIntegratedSession} from './portal-session.mjs';
import {mountReports} from './report-ui.mjs';
import {mountEntry} from './pat-entry-ui.mjs';
// No live bootstrap in this checkpoint. Supply existing Firebase SDK/auth only after a separate authorized rollout.
export function mountIntegrated({auth,sdk,db,root=document,win=window,now=Date.now}){
 const $=id=>root.getElementById(id);
 const session=createIntegratedSession({auth,sdk,db,now});
 let entry=null,reports=null,timer=null,serial=0,disposed=false,loading=false;
 function setStatus(t){$('access-status').textContent=t}
 function erase(){serial++;loading=false;clearTimeout(timer);timer=null;entry?.dispose();reports?.dispose();entry=null;reports=null;session.clear();$('app-work').hidden=true;$('tab-entry').hidden=true;$('school-name').textContent='';$('school-meta').textContent='';$('report-preview').replaceChildren();$('print-stage').replaceChildren();$('report-student').replaceChildren()}
 function close(t){erase();setStatus(t)}
 function tabs(which){if(!session.status().active)return close('प्रवेश बंद आहे.');if(which==='entry'&&!session.status().write)return; if(which==='reports'&&entry?.isDirty()){setStatus('प्रथम गुणनोंदीतील बदल जतन करा किंवा रद्द करा.');return} $('reports-section').hidden=which!=='reports';$('entry-section').hidden=which!=='entry';$('tab-entry').classList.toggle('active',which==='entry');$('tab-reports').classList.toggle('active',which==='reports');if(which==='reports')reports?.refresh()}
 function schedule(){
  clearTimeout(timer);const s=session.status();if(!s.active)return close('प्रवेशाची मुदत संपली.');
  const until=Math.min(s.expiresAt,s.write?s.writeExpiresAt:s.expiresAt)-now(),stamp=serial;
  timer=setTimeout(async()=>{
   if(stamp!==serial)return;
   if(root.visibilityState==='hidden')return close('सत्र पुन्हा तपासा.');
   if(session.status().busy){schedule();return}
   if(!session.status().active)return close('प्रवेशाची मुदत संपली.');
   const check=await session.recheck();if(stamp!==serial)return;
   if(!check.active)return close('खासगी प्रवेश बंद आहे.');
   // A new or revoked write window requires reload; never retain stale entry controls.
   if(check.write!==!!entry)return close('गुणनोंदीची परवानगी बदलली. पुन्हा तपासा.');
   schedule();
  },Math.max(150,Math.min(30000,until)));
 }
 async function load(){
  if(disposed||loading||root.visibilityState==='hidden')return;
  if(entry?.isDirty()&&!win.confirm('जतन न केलेले बदल सोडून पुन्हा पडताळणी करायची?'))return;
  erase();const stamp=serial;
  if(!auth.currentUser){setStatus('AI साथीच्या विद्यमान खात्याने लॉगिन करा.');return}
  if(!auth.currentUser.emailVerified){setStatus('ईमेल पडताळणी पूर्ण करा.');return}
  loading=true;setStatus('सुरक्षित नोंदींची सर्व्हर पडताळणी सुरू आहे…');
  const r=await session.load();if(stamp!==serial||disposed)return;loading=false;
  if(!r.active)return close('खासगी PAT प्रवेश अद्याप सुरू नाही किंवा पडताळणी अयशस्वी झाली.');
  $('school-name').textContent=r.base.school.name;$('school-meta').textContent='UDISE : '+r.base.school.udise+' | '+r.students+' विद्यार्थी';
  reports=mountReports({root,getData:session.getData,dirty:()=>!!entry?.isDirty(),authorize:async()=>{const a=await session.authorizeReport();return stamp===serial&&a.ok},onDenied:()=>close('अहवालाची परवानगी किंवा नोंद बदलली. सुरक्षितपणे पुन्हा तपासा.')});
  if(r.write)entry=mountEntry({root,data:r.base,initialOverlay:r.overlay,confirmSave:win.confirm.bind(win),save:async(rows)=>{
   const result=await session.save(rows,{onProgress:(n,t)=>setStatus(n+' / '+t+' नोंदी सर्व्हरकडे स्वीकारल्या; पडताळणी बाकी.')});
   if(stamp!==serial)return {status:'stopped',saved:0};
   if(result.status!=='saved'){close('गुण जतन निश्चित नाहीत. '+result.saved+' नोंदी पडताळल्या; पुन्हा तपासा.');return result}
   setStatus(result.saved+' विद्यार्थ्यांच्या गुणांची सर्व्हरवरून पुन्हा पडताळणी झाली.');
   if(!result.write){close('गुण जतन झाले; गुणलेखनाची मुदत संपली. पुन्हा तपासा.');return result} reports.refresh();return result;
  }});
  $('tab-entry').hidden=!entry;$('app-work').hidden=false;tabs('reports');
  setStatus(r.write?'खासगी गुणनोंद चाचणी सक्रिय — सर्व्हर पडताळणी आवश्यक.':'केवळ वाचन — नवीन गुणनोंद बंद आहे.');schedule();
 }
 $('refresh-access').disabled=false;$('logout-access').disabled=false;
 const unsubscribe=sdk.onIdTokenChanged(auth,()=>{erase();void load()},()=>close('प्रवेश पडताळणी अयशस्वी.'));
 const hide=()=>close('सत्र पुन्हा तपासा.'),visibility=()=>{if(root.visibilityState==='hidden')hide();else void load()};
 const shown=e=>{if(e.persisted)void load()};win.addEventListener('pagehide',hide);win.addEventListener('pageshow',shown);root.addEventListener('visibilitychange',visibility);
 $('tab-reports').onclick=()=>tabs('reports');$('tab-entry').onclick=()=>tabs('entry');$('refresh-access').onclick=()=>void load();
 $('logout-access').onclick=async()=>{close('लॉगआउट केले जात आहे…');try{await sdk.signOut(auth);win.location.replace('education.html')}catch{setStatus('लॉगआउट अयशस्वी; पुन्हा प्रयत्न करा.')}};
 return {dispose(){disposed=true;unsubscribe?.();win.removeEventListener('pagehide',hide);win.removeEventListener('pageshow',shown);root.removeEventListener('visibilitychange',visibility);erase()},reload:load};
}
