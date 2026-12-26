import {initializeApp,getApps,getApp} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js';
import {getAuth,onAuthStateChanged} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js';
import {getFirestore,collection,doc,getDocFromServer,getDocsFromServer,runTransaction,serverTimestamp,Timestamp} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js';
import {firebaseConfig,annualFee} from './cce-config.js?v=299';
const app=getApps().length?getApp():initializeApp(firebaseConfig),auth=getAuth(app),db=getFirestore(app),list=document.getElementById('requests'),status=document.getElementById('status');
function text(tag,value){const e=document.createElement(tag);e.textContent=value;return e}
async function render(user){
 list.replaceChildren();
 if(!user?.emailVerified||(await getDocFromServer(doc(db,'cceAdmins',user.uid))).data()?.email!==user.email){status.textContent='फक्त अधिकृत व्यवस्थापकाला प्रवेश.';return}
 const snap=await getDocsFromServer(collection(db,'cceRequests'));
 if(auth.currentUser?.uid!==user.uid)return;
 status.textContent='बँक/UPI खात्यात प्रत्यक्ष जमा झाल्याची खात्री करूनच मंजूर करा.';
 for(const item of snap.docs.filter(d=>d.data().status==='pending')){
  const d=item.data(),card=text('article',''),title=text('h3','शाळा खाते: '+item.id);
  card.append(title,text('p','UTR: '+d.utr+' • ₹'+d.amountINR),text('small','प्रत्यक्ष बँक जमा तपासा. एक UTR एकदाच मंजूर करता येतो.'));
  for(const accept of [true,false]){
   const button=text('button',accept?'पेमेंट तपासले — मंजूर करा':'विनंती नाकारा');card.append(button);
   button.onclick=async()=>{
    if(!confirm(accept?'या UTR चे ₹'+annualFee+' प्रत्यक्ष प्राप्त झाले आहेत का?':'ही विनंती नाकारायची?'))return;
    button.disabled=true;
    try{
     await runTransaction(db,async tx=>{
      const request=doc(db,'cceRequests',item.id),sub=doc(db,'cceSubscriptions',item.id);
      const live=(await tx.get(request)).data();
      if(live?.status!=='pending'||live.utr!==d.utr||live.amountINR!==annualFee)throw Error('Changed request');
      if(!accept){tx.update(request,{status:'declined',reviewedAt:serverTimestamp()});return}
      const receipt=doc(db,'ccePaymentRefs',live.utr);
      const [r,p]=await Promise.all([tx.get(receipt),tx.get(sub)]);
      if(r.exists())throw Error('UTR already used');
      const prior=p.data(),oldEnd=prior?.active?prior.expiresAt?.toMillis()||0:0,start=new Date(Math.max(Date.now(),oldEnd));
      const end=new Date(start);end.setUTCFullYear(end.getUTCFullYear()+1);
      tx.set(receipt,{uid:item.id,approvedAt:serverTimestamp()});
      tx.set(sub,{active:true,trial:false,expiresAt:Timestamp.fromDate(end),approvedAt:serverTimestamp()});
      tx.update(request,{status:'approved',reviewedAt:serverTimestamp()});
     });await render(user)
    }catch{status.textContent='मंजुरी झाली नाही. UTR आधी वापरला आहे किंवा विनंती बदलली आहे.';button.disabled=false}
   }
  }list.append(card)
 }
 if(!list.children.length)list.append(text('p','सध्या प्रलंबित विनंती नाही.'));
}
onAuthStateChanged(auth,user=>{list.replaceChildren();if(!user){status.textContent='लॉगिन आवश्यक.';return}render(user).catch(()=>{list.replaceChildren();status.textContent='अधिकृत प्रवेश मिळाला नाही.'})});
