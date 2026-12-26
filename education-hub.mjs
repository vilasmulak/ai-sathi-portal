import {initializeApp,getApps,getApp} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js';
import {getAuth,onAuthStateChanged,signOut} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js';
import {getFirestore,doc,getDocFromServer} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js';
import {firebaseConfig} from './cce-config.js';
import {serviceState,selectedLogin,accessUrl,servicesFor} from './education-hub-state.mjs?v=2';
const app=getApps().length?getApp():initializeApp(firebaseConfig),auth=getAuth(app),db=getFirestore(app),$=id=>document.getElementById(id);
const states={},models={};
let current=null,epoch=0,filter='all',lastChecked=0,loading=false;
const date=new Intl.DateTimeFormat('mr-IN',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Kolkata'});
const currency=new Intl.NumberFormat('mr-IN',{style:'currency',currency:'INR',maximumFractionDigits:0});
const read=async(path)=>{try{const snap=await getDocFromServer(doc(db,...path));return {ok:true,data:snap.exists()?snap.data():null}}catch{return {ok:false,data:null}}};
function filterCards(){
 const ids=servicesFor(filter,states);
 document.querySelectorAll('[data-service]').forEach(c=>c.hidden=!ids.includes(c.dataset.service));
 $('empty').hidden=ids.length!==0;
 document.querySelectorAll('[data-filter]').forEach(b=>{const on=b.dataset.filter===filter;b.classList.toggle('active',on);b.setAttribute('aria-pressed',String(on))});
}
function render(){
 for(const service of ['poshan','cce']){
  const state=states[service]=serviceState({service,user:current,...models[service]});
  const card=document.querySelector('[data-service="'+service+'"]');
  card.dataset.active=String(state.active);
  const badge=card.querySelector('[data-state]');
  badge.textContent=state.label;
  badge.className='badge '+(state.active?'good':['pending','verify','expired'].includes(state.kind)?'warn':state.kind==='unknown'?'bad':'special');
  const price=card.querySelector('[data-price]');
  price.textContent=state.owner?'आजीवन मोफत':state.price!==null?currency.format(state.price)+' / वर्ष':(state.kind==='closed'?'शुल्क सुरू नाही':'शुल्क निश्चित होत आहे');
  const d=card.querySelector('[data-detail]');
  d.textContent=state.expires?state.detail+' : '+date.format(new Date(state.expires)):state.detail;
  const a=card.querySelector('[data-action]');
  a.textContent=state.action;a.href=current?accessUrl[service]:selectedLogin(service);
  card.querySelector('[data-admin]').hidden=!state.owner;
 }
 $('activeCount').textContent=String(['poshan','cce'].filter(s=>states[s]?.active).length);
 filterCards();
}
function pending(){
 for(const s of ['poshan','cce']){
  const c=document.querySelector('[data-service="'+s+'"]');
  c.dataset.active='false';c.querySelector('[data-admin]').hidden=true;
  c.querySelector('[data-state]').textContent='स्थिती तपासत आहोत…';c.querySelector('[data-state]').className='badge special';
  c.querySelector('[data-action]').href=current?accessUrl[s]:selectedLogin(s);
  c.querySelector('[data-action]').textContent=current?'सेवा उघडा':'लॉगिन करा';
  c.querySelector('[data-detail]').textContent='';c.querySelector('[data-price]').textContent=s==='poshan'?'₹299 / वर्ष':'शुल्क निश्चित होत आहे';
 }
 $('activeCount').textContent='—';
}
async function loadCurrent(user){
 const run=++epoch;current=user;loading=true;lastChecked=Date.now();models.poshan={};models.cce={};states.poshan={active:false};states.cce={active:false};
 $('guest').hidden=!!user;$('account').hidden=!user;$('summary').hidden=!user;$('profileText').hidden=true;
 $('headline').textContent=user?'आपल्या शाळेच्या सेवा':'शिक्षण सेवा, एका ठिकाणी';
 $('intro').textContent=user?'सक्रिय सेवा थेट उघडा. इतर सुविधा स्वतंत्रपणे निवडा.':'एकदा नोंदणी करा. ज्या सुविधेची गरज आहे, फक्त तीच निवडा आणि तिचेच सदस्यत्व घ्या.';
 $('status').textContent='';
 if(!user){loading=false;filter='all';render();return}
 pending();filterCards();
 const uid=user.uid,verified=user.emailVerified===true;
 const empty=Promise.resolve({ok:true,data:null});
 const [profile,ps,pa,pr,cs,ca,cr,offer]=await Promise.all([
  read(['users',uid]), read(['pmPoshanSubscriptions',uid]),verified?read(['pmPoshanAdmins',uid]):empty,read(['pmPoshanRequests',uid]),
  verified?read(['cceSubscriptions',uid]):empty,verified?read(['cceAdmins',uid]):empty,verified?read(['cceRequests',uid]):empty,verified?read(['cceOffering','current']):empty
 ]);
 if(run!==epoch||auth.currentUser?.uid!==uid)return;
 models.poshan={plan:ps.data,admin:pa.data,request:pr.data,failed:!ps.ok||!pa.ok||!pr.ok};
 models.cce={plan:cs.data,admin:ca.data,request:cr.data,offering:offer.data,failed:!cs.ok||!ca.ok||!cr.ok||!offer.ok};
 const p=profile.data||{};const identity=[p.teacherName||user.displayName,p.schoolName,[p.taluka,p.district].filter(Boolean).join(' / ')].filter(Boolean);
 $('profileText').textContent=identity.join(' • ')||'शाळा प्रोफाइलमधून माहिती अद्ययावत करा.';$('profileText').hidden=false;
 loading=false;render();
}
document.querySelectorAll('[data-filter]').forEach(b=>b.onclick=()=>{filter=b.dataset.filter;filterCards()});
$('logout').onclick=async()=>{try{await signOut(auth)}catch{$('status').textContent='बाहेर पडता आले नाही. पुन्हा प्रयत्न करा.'}};
onAuthStateChanged(auth,user=>void loadCurrent(user));
window.addEventListener('pageshow',e=>{if(e.persisted)void loadCurrent(auth.currentUser)});
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&!loading&&Date.now()-lastChecked>30000)void loadCurrent(auth.currentUser)});
setInterval(()=>{if(!loading&&current)render()},60000);
