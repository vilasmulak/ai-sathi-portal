// Emulator-only adapter. Inject the Firebase modular SDK and a demo database.
// No live Firebase configuration, payment link, real QR, or secrets in this module.
export const price=50, days=365, yearMs=365*86400000;
export const syntheticUdise=x=>typeof x==='string'&&/^000000\d{5}$/.test(x);
export const validUtr=x=>typeof x==='string'&&/^\d{12}$/.test(x);
const ms=x=>typeof x?.toMillis==='function'?x.toMillis():typeof x==='number'?x:NaN;
export function membershipState(m,now=Date.now()){
 if(m?.kind==='lifetime')return {active:true,lifetime:true,price:0,expires:null};
 const anchor=ms(m?.anchor),years=m?.years;
 if(m?.kind!=='annual'||!Number.isFinite(anchor)||!Number.isInteger(years)||years<1||years>10)return {active:false,lifetime:false,price,expires:null};
 const expires=anchor+years*yearMs;return {active:expires>now,lifetime:false,price,expires};
}
export function verifyIdentity(user){if(!user?.uid||typeof user.email!=='string'||user.emailVerified!==true)throw Error('Verified email required');}
export function validateEnrollment(user,school){verifyIdentity(user);if(!syntheticUdise(school?.udise)||typeof school?.schoolName!=='string'||!school.schoolName.trim()||school.schoolName.trim().length>200)throw Error('Use a synthetic school UDISE');return {uid:user.uid,email:user.email,schoolName:school.schoolName.trim(),udise:school.udise,synthetic:true};}
export function nextAnnualPlan(old,now=Date.now()){
 const state=membershipState(old,now);if(state.lifetime)throw Error('Lifetime membership is immutable');
 if(state.active){if(old.years>=10)throw Error('Renewal limit');return {anchor:old.anchor,years:old.years+1};}
 return {anchor:null,years:1}; // Server timestamp injected into new/expired plans
}
export function createStageAdapter(sdk,db){
 const {doc,getDoc,setDoc,runTransaction,serverTimestamp}=sdk;
 const ref=(collection,key)=>doc(db,collection,key);
 const requireStage=async()=>{
  const s=await getDoc(ref('patStageConfig','current'));
  if(!s.exists()||s.data().enabled!==true||s.data().syntheticOnly!==true)throw Error('Staging is not enabled');
 };
 return {
  async register(user,school){await requireStage();const d=validateEnrollment(user,school);await setDoc(ref('patStageEnrollments',user.uid),{...d,createdAt:serverTimestamp()});},
  async request(user,utr){
   verifyIdentity(user);if(!validUtr(utr))throw Error('12-digit UTR required');await requireStage();
   const enrollment=await getDoc(ref('patStageEnrollments',user.uid));
   if(!enrollment.exists()||!syntheticUdise(enrollment.data().udise))throw Error('Register a synthetic school first');
   await setDoc(ref('patStagePaymentRequests',user.uid),{uid:user.uid,udise:enrollment.data().udise,utr,amountINR:price,status:'pending',requestedAt:serverTimestamp()});
  },
  async review(admin,uid,approve,verifiedReceipt){
   verifyIdentity(admin);if(typeof uid!=='string'||!uid||uid===admin.uid)throw Error('Cannot approve own account');
   if(approve!==true&&approve!==false)throw Error('Choose approve or decline');
   if(approve&&verifiedReceipt!==true)throw Error('Confirm synthetic payment manually');
   await requireStage();
   return runTransaction(db,async tx=>{
    const paymentRef=ref('patStagePaymentRequests',uid),memberRef=ref('patStageMemberships',uid);
    const pSnap=await tx.get(paymentRef),enrollSnap=await tx.get(ref('patStageEnrollments',uid));
    if(!pSnap.exists()||!enrollSnap.exists())throw Error('No request');
    const p=pSnap.data(),e=enrollSnap.data();
    if(p.status!=='pending'||p.uid!==uid||p.amountINR!==price||!validUtr(p.utr)||p.udise!==e.udise||!syntheticUdise(p.udise))throw Error('Invalid pending request');
    const stamps={reviewedAt:serverTimestamp(),reviewedBy:admin.uid};
    if(!approve){tx.update(paymentRef,{status:'declined',...stamps});return {status:'declined'};}
    const [mSnap,rSnap,cSnap]=await Promise.all([tx.get(memberRef),tx.get(ref('patStageVerifiedPayments',p.utr)),tx.get(ref('patStageSchoolClaims',p.udise))]);
    if(rSnap.exists())throw Error('UTR already approved');
    if(cSnap.exists()&&cSnap.data().uid!==uid)throw Error('UDISE already assigned');
    const old=mSnap.exists()?mSnap.data():null,newPlan=nextAnnualPlan(old);
    if(!cSnap.exists())tx.set(ref('patStageSchoolClaims',p.udise),{uid,verifiedAt:serverTimestamp(),verifiedBy:admin.uid});
    tx.set(ref('patStageVerifiedPayments',p.utr),{uid,udise:p.udise,amountINR:price,approvedAt:serverTimestamp(),approvedBy:admin.uid});
    tx.set(memberRef,{uid,udise:p.udise,kind:'annual',anchor:newPlan.anchor??serverTimestamp(),years:newPlan.years,lastUtr:p.utr,approvedAt:serverTimestamp(),approvedBy:admin.uid});
    tx.update(paymentRef,{status:'approved',...stamps});
    return {status:'approved'};
   });
  }
 };
}

