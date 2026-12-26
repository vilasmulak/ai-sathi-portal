import {initializeApp,getApps,getApp} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js';
import {getAuth,onAuthStateChanged,signOut,sendEmailVerification,reload,getIdToken} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js';
import * as S from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js';
import {firebaseConfig,annualFee} from './cce-config.js?v=299';
import {makeCCEApi} from './cce-data.mjs';
const {doc,getDocFromServer,getFirestore,runTransaction,serverTimestamp,onSnapshot}=S;
const app=getApps().length?getApp():initializeApp(firebaseConfig),auth=getAuth(app),db=getFirestore(app);
const el=id=>document.getElementById(id);
let active=false,uid=null,stop=[],timeout,session=0;
function cleanup(){active=false;clearTimeout(timeout);stop.splice(0).forEach(x=>x());delete window.CCE_BRIDGE;delete window.CCE_OWNER;el('workspace').hidden=true;el('workspace').removeAttribute('srcdoc');el('gate').hidden=false;['login','verify','verifyAgain','verifyHelp','verifyPreview','trial','payment','admin'].forEach(x=>el(x).hidden=true)}
function status(s){el('status').textContent=s}
function valid(p){return p?.trial===true?p.startsAt?.toMillis()+7*86400000>Date.now():p?.active===true&&p.expiresAt?.toMillis()>Date.now()}
function lock(s){cleanup();status(s)}
el('logout').onclick=async()=>{cleanup();await signOut(auth);location.replace('education.html')};
async function loadBundle(){
 const manifest=(await getDocFromServer(doc(db,'ccePremiumAssets','manifest'))).data();
 if(manifest?.format!=='aes256gcm-gzip-v1'||typeof manifest.key!=='string'||!(/^[a-f0-9]{64}$/).test(manifest.sha256))throw Error('Protected bundle unavailable');
 const asset=manifest.version==='134.0-multi-2'?'cce-assets-v2.b64':'cce-assets.b64';
 const response=await fetch(asset+'?v='+encodeURIComponent(manifest.version),{cache:'no-store'});
 if(!response.ok)throw Error('Protected asset missing');
 const keyBytes=Uint8Array.from(atob(manifest.key), c=>c.charCodeAt(0));
 const file=Uint8Array.from(atob((await response.text()).trim()),c=>c.charCodeAt(0));
 if(keyBytes.length!==32||file.length<29||file.length>1500000)throw Error('Invalid encrypted asset');
 const key=await crypto.subtle.importKey('raw',keyBytes,{name:'AES-GCM'},false,['decrypt']);
 const zipped=await crypto.subtle.decrypt({name:'AES-GCM',iv:file.slice(0,12)},key,file.slice(12));
 const plain=await new Response(new Blob([zipped]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
 const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',plain)),x=>x.toString(16).padStart(2,'0')).join('');
 if(digest!==manifest.sha256)throw Error('Protected bundle checksum mismatch');
 return new TextDecoder('utf-8',{fatal:true}).decode(plain);
}
async function updateGate(user){
 const run=++session;cleanup();uid=user?.uid||null;el('logout').hidden=!user;
 if(!user){status('AI साथीच्या विद्यमान खात्याने लॉगिन करा.');el('login').hidden=false;return}
 if(!user.emailVerified){
  const sent=el('verify'),again=el('verifyAgain'),help=el('verifyHelp');
  const prompt='सुरक्षेसाठी ईमेल पडताळणी करा. खाली ₹'+annualFee+' वार्षिक शुल्काची झलक आहे. पेमेंट नोंदवण्यासाठी किंवा ७ दिवसांचा मोफत डेमो सुरू करण्यासाठी पडताळणी आवश्यक.';
  status(prompt);sent.hidden=false;again.hidden=false;help.hidden=false;el('verifyPreview').hidden=false;sent.disabled=false;again.disabled=false;
  help.textContent='नोंदणीकृत ईमेल: '+(user.email||'तुमचा ईमेल')+' • Inbox किंवा Spam मधील लिंक उघडा आणि “पडताळणी झाली? तपासा” दाबा.';
  let busy=false;
  const same=()=>run===session&&auth.currentUser?.uid===user.uid;
  async function act(task){if(busy||!same())return;busy=true;sent.disabled=true;again.disabled=true;try{await task()}finally{busy=false;if(same()){sent.disabled=false;again.disabled=false}}}
  sent.onclick=()=>act(async()=>{
   status('ईमेल पडताळणी लिंक पाठवत आहोत…');
   try{await sendEmailVerification(user);if(same())status('पडताळणी लिंक पाठवली. Inbox / Spam तपासा, लिंक उघडा आणि “पडताळणी झाली? तपासा” दाबा.')}
   catch(e){if(same())status(e?.code==='auth/too-many-requests'?'अनेक प्रयत्न झाले. आधीची लिंक तपासा किंवा थोड्या वेळाने पुन्हा प्रयत्न करा.':e?.code==='auth/network-request-failed'?'इंटरनेट कनेक्शन तपासून पुन्हा प्रयत्न करा.':'ईमेल पाठवता आला नाही. ईमेल पत्ता तपासा आणि पुन्हा प्रयत्न करा.')}
  });
  async function check(show){return act(async()=>{
   if(show)status('ईमेल पडताळणी तपासत आहोत…');
   try{
    await reload(user);if(!same())return;
    if(!user.emailVerified){if(show)status('ईमेल अजून पडताळलेला नाही. Inbox / Spam मधील पडताळणी लिंक उघडा.');return}
    await getIdToken(user,true);if(same())await updateGate(user);
   }catch(e){if(same()&&show)status('पडताळणी तपासता आली नाही. इंटरनेट तपासा; आवश्यक असल्यास पुन्हा लॉगिन करा.')}
  })}
  again.onclick=()=>check(true);await check(false);return
 }
 const ref=doc(db,'cceSubscriptions',uid),role=doc(db,'cceAdmins',uid),req=doc(db,'cceRequests',uid);
 try{
  const [r,p,off,q]=await Promise.all([getDocFromServer(role),getDocFromServer(ref),getDocFromServer(doc(db,'cceOffering','current')),getDocFromServer(req)]);
  if(run!==session)return;
  const owner=r.data()?.email===user.email, offering=off.data(), pass=p.data();
  el('admin').hidden=!owner;
  if(!owner&&!valid(pass)){
   status(pass?'सदस्यत्व संपले आहे. शाळेच्या नोंदी सुरक्षित आहेत.':'सदस्यत्व किंवा मोफत डेमो सुरू करा.');
   if(offering?.enabled!==true){status('CCE बहुशाळा आवृत्ती अद्याप नोंदणीसाठी खुली नाही.');return}
   if(!p.exists()){el('trial').hidden=false;el('trial').onclick=async()=>{el('trial').disabled=true;try{await runTransaction(db,async tx=>{if((await tx.get(ref)).exists())throw Error('Trial already used');tx.set(ref,{trial:true,startsAt:serverTimestamp()})});location.reload()}catch{status('डेमो सुरू झाला नाही. पुन्हा प्रयत्न करा.');el('trial').disabled=false}}}
   if(q.data()?.status==='pending'){status('पेमेंट विनंती पडताळणीसाठी प्रलंबित आहे. पुन्हा पैसे भरू नका.');return}
   if(offering.amountINR===annualFee&&typeof offering.upi==='string'&&/^[\w.\-]+@[\w.\-]+$/.test(offering.upi)){
    el('payment').hidden=false;el('fee').textContent='₹'+annualFee+' प्रति शाळा / वर्ष';el('upi').textContent='प्राप्तकर्ता: '+(offering.payee||'')+' • UPI: '+offering.upi;el('cceQr').hidden=!(offering.upi==='9420474977-2@axl'&&offering.payee==='Nila Vilas Mulak'&&annualFee===299);
    el('pay').onclick=()=>{location.href='upi://pay?pa='+encodeURIComponent(offering.upi)+'&pn='+encodeURIComponent(offering.payee||'AI Sathi')+'&am='+annualFee+'&cu=INR&tn=AI%20Sathi%20CCE%20Annual'};
    el('submit').onclick=async()=>{const utr=el('utr').value.trim().replace(/[०-९]/g,d=>d.charCodeAt(0)-2406);if(!/^\d{12}$/.test(utr)){status('१२ अंकी UTR तपासा.');return}el('submit').disabled=true;try{await runTransaction(db,async tx=>{if((await tx.get(req)).data()?.status==='pending')throw Error('Pending');tx.set(req,{utr,status:'pending',amountINR:annualFee,requestedAt:serverTimestamp()})});el('payment').hidden=true;status('विनंती प्रलंबित आहे. पुन्हा पैसे भरू नका.')}catch{status('विनंती जतन झाली नाही.');el('submit').disabled=false}};
   }return;
  }
  active=true;
  const enforce=()=>{if(!active||auth.currentUser?.uid!==uid){lock('प्रवेश संपला. पुन्हा लॉगिन करा.');return}}
  if(!owner){
   const end=pass.trial?pass.startsAt.toMillis()+7*86400000:pass.expiresAt.toMillis();
   const timeCheck=()=>{if(Date.now()>=end){lock('सदस्यत्व संपले आहे.');return}timeout=setTimeout(timeCheck,Math.min(60000,end-Date.now()))};timeCheck();
  }
  const gateRef=owner?role:ref;
  stop.push(onSnapshot(gateRef,s=>{if(s.metadata.fromCache)return;if(owner?s.data()?.email!==user.email:!valid(s.data()))lock('प्रवेश बंद झाला. नोंदी सुरक्षित आहेत.')},()=>lock('सदस्यत्व तपासता आले नाही.')));
  const bundle=await loadBundle();if(run!==session||!active||auth.currentUser?.uid!==uid)return;
  window.CCE_OWNER=owner;
  window.CCE_BRIDGE=makeCCEApi({S,db,auth,uid,isActive:()=>active&&run===session});
  el('workspace').srcdoc=bundle;el('workspace').hidden=false;el('gate').hidden=true;
 }catch{if(run===session)lock('सुरक्षित CCE आवृत्ती उपलब्ध नाही. पुन्हा प्रयत्न करा.')}
}
onAuthStateChanged(auth,updateGate);
window.addEventListener('pagehide',()=>{cleanup()});
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
