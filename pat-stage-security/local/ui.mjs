import {accounts,fixtureFor,assertLocal} from './fixtures.mjs';
import {membershipState} from '../membership.mjs';

export function mount(api,doc=document,loc=location){
 assertLocal(loc);
 const $=id=>doc.getElementById(id), put=(id,text)=>{$(id).textContent=text;}, show=(id,on)=>{$(id).hidden=!on;};
 const view=new URLSearchParams(loc.search).get('view')==='pat'?'pat':'portal';
 let user=null,epoch=0,busy=false;
 const state=(s)=>put('status',s);
 const clear=()=>{for(const id of ['guest','account','portal','customer','admin','register-panel','member-panel','pay-panel','payment-state','active-panel','logout']) show(id,false);$('requests').replaceChildren();$('utr').value='';put('school-info','');put('member-details','');put('payment-state','');put('account-name','');put('account-email','');};
 function busyState(on){busy=on;for(const b of doc.querySelectorAll('button'))b.disabled=on;}
 function button(label,onclick,cls=''){const b=doc.createElement('button');b.type='button';b.textContent=label;b.className=cls;b.onclick=onclick;return b;}
 function presentRequests(rows){
  const root=$('requests');root.replaceChildren();
  if(!rows.length){const n=doc.createElement('p');n.textContent='प्रलंबित विनंती नाही.';root.append(n);return;}
  for(const row of rows){const e=doc.createElement('article');e.className='request';const title=doc.createElement('strong');title.textContent='UDISE '+row.udise;const body=doc.createElement('p');body.textContent='₹'+row.amountINR+' · UTR '+row.utr;const controls=doc.createElement('div');controls.className='row';controls.append(button('काल्पनिक पावती तपासून मंजूर',()=>act(()=>api.review(user,row.uid,true,true))),button('नामंजूर',()=>act(()=>api.review(user,row.uid,false,false)),'danger'));e.append(title,body,controls);root.append(e);}
 }
 async function render(candidate){
  const stamp=++epoch;user=candidate||null;clear();busyState(false);
  if(!user){show('guest',true);state('नमुना खाते निवडा.');return;}
  show('logout',true);
  const fixture=fixtureFor(user);
  if(!fixture){state('अपरिचित खाते. चाचणी प्रवेश बंद.');return;}
  show('account',true);put('account-name',fixture.label);put('account-email',fixture.email);put('verified',user.emailVerified===true?'प्रमाणित ई-मेल':'अप्रमाणित ई-मेल');$('verified').className='badge'+(user.emailVerified===true?'':' disabled');
  show('open-pat',user.emailVerified===true);
  if(user.emailVerified!==true){state('ई-मेल प्रमाणित नसल्याने PAT प्रवेश नाही.');return;}
  state('चाचणी Login यशस्वी.');if(view==='portal'){show('portal',true);return;}
  try{
   busyState(true);
   const snapshot=await api.snapshot(user);
   if(stamp!==epoch)return;
   if(snapshot.admin===true){show('admin',true);presentRequests(snapshot.requests||[]);state('Admin अधिकार तपासले.');return;}
   show('customer',true);
   if(!snapshot.enrollment){show('register-panel',true);put('member-state','नोंदणी बाकी');return;}
   put('school-info',snapshot.enrollment.schoolName+' · UDISE '+snapshot.enrollment.udise);
   const m=membershipState(snapshot.membership);const p=snapshot.payment;
   show('member-panel',true);show('active-panel',m.active);show('pay-panel',!m.lifetime&&p?.status!=='pending');
   put('member-state',m.lifetime?'आजीवन मोफत':m.active?'सक्रिय सदस्यत्व':'सदस्यत्व सक्रिय नाही');
   $('member-state').className='badge'+(m.active?'':' disabled');
   put('member-details',m.lifetime?'शुल्क ₹० · मुदत नाही':m.active?'वैधता: '+new Date(m.expires).toLocaleDateString('mr-IN'):'Admin मंजुरीनंतर प्रवेश मिळेल.');
   const labels={pending:'विनंती प्रलंबित · Admin मंजुरीची प्रतीक्षा',approved:'शुल्क विनंती मंजूर (काल्पनिक)',declined:'विनंती नामंजूर; नवीन विनंती करता येईल.'};
   show('payment-state',!!p);put('payment-state',labels[p?.status]||'');
  }catch{if(stamp===epoch){clear();show('logout',true);state('चाचणी सेवा उपलब्ध नाही किंवा प्रवेश नाकारला. प्रत्यक्ष माहिती बदललेली नाही.');}}
  finally{if(stamp===epoch)busyState(false);}
 }
 async function act(fn){
  if(busy||!user)return;
  const stamp=epoch,uid=user.uid;busyState(true);state('चाचणी विनंती तपासत आहे…');
  try{await fn();if(stamp!==epoch||user?.uid!==uid)return;await render(user);}
  catch(e){if(stamp===epoch)state('विनंती पूर्ण झाली नाही. प्रवेश, UTR किंवा चाचणी नियम तपासा.');}
  finally{if(stamp===epoch)busyState(false);}
 }
 for(const [key,a] of Object.entries(accounts))$('choices').append(button(a.label,async()=>{
  if(busy)return;busyState(true);state('काल्पनिक Login सुरू…');
  try{await api.login(key);}catch{state('चाचणी Login उपलब्ध नाही. Emulator आणि seed तपासा.');busyState(false);}
 },'choice'));
 $('logout').onclick=async()=>{if(busy)return;const stamp=++epoch;clear();busyState(true);state('Logout सुरू…');try{await api.logout();loc.replace('?view=portal');}catch{if(stamp===epoch){show('logout',true);state('Logout पूर्ण झाला नाही. पुन्हा प्रयत्न करा.');busyState(false);}}};
 $('register').onclick=()=>act(()=>api.register(user));
 $('payment-form').onsubmit=e=>{e.preventDefault();const utr=$('utr').value.trim();if(!/^\d{12}$/.test(utr)){state('१२ अंकी काल्पनिक UTR आवश्यक.');return;}act(()=>api.request(user,utr));};
 $('refresh').onclick=$('refresh-admin').onclick=()=>{if(!busy&&user)render(user);};
 clear();api.observe(render);
 return {render};
}
