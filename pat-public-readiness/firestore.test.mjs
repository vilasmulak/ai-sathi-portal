import { before, after, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import * as sdk from 'firebase/firestore';
import { createStageAdapter } from './membership.mjs';

const { doc,getDoc,setDoc,updateDoc,deleteDoc,serverTimestamp,Timestamp,collection,query,where,limit,getDocs }=sdk;
const projectId='demo-pat-stage';
const markLimits=JSON.parse(readFileSync(new URL('./mark-limits.synthetic.json',import.meta.url),'utf8'));
const alice={uid:'alice',email:'alice@example.invalid',emailVerified:true};
const bob={uid:'bob',email:'bob@example.invalid',emailVerified:true};
const reviewer={uid:'reviewer',email:'reviewer@example.invalid',emailVerified:true};
const school1={udise:'00000000001',schoolName:'Synthetic School One'};
const school2={udise:'00000000002',schoolName:'Synthetic School Two'};
const utr1='000000000001',utr2='000000000002';
let env;
const client=(u)=>env.authenticatedContext(u.uid,{email:u.email,email_verified:u.emailVerified}).firestore();
const adapter=(u)=>createStageAdapter(sdk,client(u));
const membership=(db,u)=>doc(db,'patStageMemberships',u.uid);
const payment=(db,u)=>doc(db,'patStagePaymentRequests',u.uid);
const student=(db,u,id='2-A-1')=>doc(db,'patStageEnrollments',u.uid,'students',id);
const validStudent=()=>({grade:'2',division:'A',roll:'1',name:'Synthetic Student',gender:'Female',marks:{marathi:{absent:false,marks:[5,2,3,2,2,2,3,2,3,2,2,2]}},createdAt:serverTimestamp(),updatedAt:serverTimestamp()});
async function reviewSchool(u,school){await seed(db=>setDoc(doc(db,'patStageSchoolProofs',u.uid),{uid:u.uid,udise:school.udise,state:'verified',verifiedBy:reviewer.uid,verifiedAt:serverTimestamp()}));}
async function enroll(u,school){await adapter(u).register(u,school);await reviewSchool(u,school);}
async function request(u,utr){await adapter(u).request(u,utr);}
async function approve(u){return adapter(reviewer).review(reviewer,u.uid,true,true);}
async function active(u,school,utr){await enroll(u,school);await request(u,utr);await approve(u);}
async function seed(fn){await env.withSecurityRulesDisabled(async context=>fn(context.firestore()));}

before(async()=>{
 const endpoint=process.env.FIRESTORE_EMULATOR_HOST;
 if(!endpoint||!/^127\.0\.0\.1:\d+$/.test(endpoint))throw Error('Run only against the local Firestore emulator');
 env=await initializeTestEnvironment({projectId,firestore:{rules:readFileSync(new URL('./firestore.rules',import.meta.url),'utf8')}});
});
after(async()=>{await env?.cleanup();});
beforeEach(async()=>{
 await env.clearFirestore();
 await seed(async db=>{
  await setDoc(doc(db,'patStageConfig','current'),{enabled:true,syntheticOnly:true});
  await setDoc(doc(db,'patStageAdmins',reviewer.uid),{email:reviewer.email});
  for(const [grade,limits] of Object.entries(markLimits)) await setDoc(doc(db,'patStageMarkLimits',grade),limits);
 });
});

test('anonymous and unverified accounts cannot use staging; users cannot self-assign admin',async()=>{
 const unauth=env.unauthenticatedContext().firestore();
 await assertFails(getDoc(doc(unauth,'patStageConfig','current')));
 const unverified={...alice,emailVerified:false};
 await assertFails(getDoc(doc(client(unverified),'patStageConfig','current')));
 await assertFails(setDoc(doc(client(alice),'patStageAdmins',alice.uid),{email:alice.email}));
});
test('enrollment must be synthetic and owned; cross-school reads fail',async()=>{
 const a=client(alice);
 await assertFails(setDoc(doc(a,'patStageEnrollments',bob.uid),{uid:bob.uid,email:bob.email,...school2,synthetic:true,createdAt:serverTimestamp()}));
 await assertFails(setDoc(doc(a,'patStageEnrollments',alice.uid),{uid:alice.uid,email:alice.email,udise:'27100000000',schoolName:'Invalid test school',synthetic:true,createdAt:serverTimestamp()}));
 await enroll(alice,school1);await enroll(bob,school2);
 await assertFails(getDoc(doc(a,'patStageEnrollments',bob.uid)));
 await assertFails(updateDoc(doc(a,'patStageEnrollments',alice.uid),{udise:school2.udise}));
});
test('unpaid student access, forged membership and wrong fee fail',async()=>{
 await enroll(alice,school1);const a=client(alice);
 await assertFails(setDoc(student(a,alice),validStudent()));
 await assertFails(setDoc(membership(a,alice),{uid:alice.uid,udise:school1.udise,kind:'lifetime'}));
 await assertFails(setDoc(payment(a,alice),{uid:alice.uid,udise:school1.udise,utr:utr1,amountINR:1,status:'pending',requestedAt:serverTimestamp()}));
});
test('payment review alone does not activate; atomic approval does',async()=>{
 await enroll(alice,school1);await request(alice,utr1);
 const a=client(alice),r=client(reviewer);
 await assertFails(updateDoc(payment(a,alice),{status:'approved',reviewedBy:alice.uid,reviewedAt:serverTimestamp()}));
 await assertFails(updateDoc(payment(r,alice),{status:'approved',reviewedBy:reviewer.uid,reviewedAt:serverTimestamp()}));
 await assertSucceeds(getDocs(query(collection(r,'patStagePaymentRequests'),where('status','==','pending'),limit(100))));
 await approve(alice);
 const m=(await assertSucceeds(getDoc(membership(a,alice)))).data();
 assert.equal(m.kind,'annual');assert.equal(m.years,1);assert.equal(m.lastUtr,utr1);
 await assertSucceeds(setDoc(student(a,alice),validStudent()));
 await assertSucceeds(getDoc(student(a,alice)));
});
test('active school can edit valid marks only; no cross-school access or permanent deletes',async()=>{
 await active(alice,school1,utr1);await active(bob,school2,utr2);
 const a=client(alice),b=client(bob);
 await assertSucceeds(setDoc(student(a,alice),validStudent()));
 await assertFails(getDoc(student(b,alice)));
 await assertFails(setDoc(student(b,alice,'2-A-2'),{...validStudent(),roll:'2'}));
 await assertFails(updateDoc(student(a,alice),{marks:{marathi:{absent:false,marks:[6,2,3,2,2,2,3,2,3,2,2,2]}},updatedAt:serverTimestamp()}));
 await assertFails(updateDoc(student(a,alice),{marks:{marathi:{absent:true,marks:[5,2,3,2,2,2,3,2,3,2,2,2]}},updatedAt:serverTimestamp()}));
 await assertSucceeds(updateDoc(student(a,alice),{marks:{marathi:{absent:false,marks:[4,2,3,2,2,2,3,2,3,2,2,2]}},updatedAt:serverTimestamp()}));
 await assertFails(deleteDoc(student(a,alice)));
});
test('duplicate receipt and school ownership cannot be approved twice',async()=>{
 await enroll(alice,school1);await enroll(bob,school2);
 await request(alice,utr1);await request(bob,utr1);await approve(alice);
 await assert.rejects(approve(bob),/UTR already approved/);
 assert.equal((await getDoc(membership(client(bob),bob))).exists(),false);
});
test('duplicate UDISE is rejected even with different receipt',async()=>{
 await enroll(alice,school1);await enroll(bob,school1);
 await request(alice,utr1);await request(bob,utr2);await approve(alice);
 await assert.rejects(approve(bob),/UDISE already assigned/);
 assert.equal((await getDoc(membership(client(bob),bob))).exists(),false);
});
test('lifetime membership is seeded only by trusted administrator and never charged',async()=>{
 await enroll(alice,school1);
 await seed(db=>setDoc(membership(db,alice),{uid:alice.uid,udise:school1.udise,kind:'lifetime'}));
 const a=client(alice);
 await assertSucceeds(setDoc(student(a,alice),validStudent()));
 await assertFails(setDoc(payment(a,alice),{uid:alice.uid,udise:school1.udise,utr:utr1,amountINR:50,status:'pending',requestedAt:serverTimestamp()}));
 await assertFails(updateDoc(membership(a,alice),{kind:'annual'}));
});
test('renewal preserves paid term, then expired access is denied',async()=>{
 await active(alice,school1,utr1);const a=client(alice);
 const old=(await getDoc(membership(a,alice))).data();
 await request(alice,utr2);await approve(alice);
 const renewed=(await getDoc(membership(a,alice))).data();
 assert.equal(renewed.years,2);assert.equal(renewed.anchor.toMillis(),old.anchor.toMillis());
 await seed(db=>updateDoc(membership(db,alice),{anchor:Timestamp.fromMillis(Date.now()-3*365*86400000)}));
 await assertFails(setDoc(student(a,alice),validStudent()));
});
test('declining payment and disabling stage cannot grant access',async()=>{
 await enroll(alice,school1);await request(alice,utr1);
 await adapter(reviewer).review(reviewer,alice.uid,false,false);
 const a=client(alice);
 assert.equal((await getDoc(payment(a,alice))).data().status,'declined');
 await assertFails(setDoc(student(a,alice),validStudent()));
 await request(alice,utr2);await approve(alice);
 await seed(db=>updateDoc(doc(db,'patStageConfig','current'),{enabled:false}));
 await assertFails(setDoc(student(a,alice),validStudent()));
});

test('grade 7 and 8 retain all three subjects via independent validated saves; multi-subject mutation denied',async()=>{
 await active(alice,school1,utr1);
 const a=client(alice);
 const max7={marathi:[8,2,6,5,4,4,5,4,5,5,4,6,2],math:[5,5,9,8,3,6,6,6,4,4,4],eng:[5,5,6,6,6,6,4,6,6,4,6]};
 const max8={marathi:[5,5,6,5,5,5,7,6,5,6,5],math:[5,5,9,4,7,6,9,7,6,2],eng:[5,5,6,6,6,6,5,6,6,4,5]};
 for(const [g,maximum] of [['7',max7],['8',max8]]){
  const marks=Object.fromEntries(Object.entries(maximum).map(([key,m])=>[key,{absent:false,marks:m.slice()}]));
  const path=student(a,alice,g+'-A-1');
  await assertFails(setDoc(path,{...validStudent(),grade:g,marks}));
  await assertSucceeds(setDoc(path,{...validStudent(),grade:g,marks:{}}));
  for(const [key,record] of Object.entries(marks)){
   await assertSucceeds(updateDoc(path,{['marks.'+key]:record,updatedAt:serverTimestamp()}));
  }
  assert.deepEqual((await getDoc(path)).data().marks,marks);
  const valid=structuredClone(marks);valid.marathi.marks[0]=0;valid.math.marks[1]=null;
  await assertFails(updateDoc(path,{marks:valid,updatedAt:serverTimestamp()})); // two changed subjects
  await assertSucceeds(updateDoc(path,{'marks.marathi':valid.marathi,updatedAt:serverTimestamp()}));
  await assertSucceeds(updateDoc(path,{'marks.math':valid.math,updatedAt:serverTimestamp()}));
  assert.deepEqual((await getDoc(path)).data().marks,valid);
  const invalid=structuredClone(valid.eng);invalid.marks[invalid.marks.length-1]+=1;
  await assertFails(updateDoc(path,{'marks.eng':invalid,updatedAt:serverTimestamp()}));
  const extra=structuredClone(valid.math);extra.unexpected=true;
  await assertFails(updateDoc(path,{'marks.math':extra,updatedAt:serverTimestamp()}));
  const broken=structuredClone(valid.math);broken.marks.pop();
  await assertFails(updateDoc(path,{'marks.math':broken,updatedAt:serverTimestamp()}));
  await assertFails(updateDoc(path,{'marks.unknown':{absent:false,marks:[1]},updatedAt:serverTimestamp()}));
  assert.deepEqual((await getDoc(path)).data().marks,valid);
 }
});


test('payment request cannot substitute for independently verified school ownership',async()=>{
 await adapter(alice).register(alice,school1);
 const a=client(alice);
 await assertFails(setDoc(doc(a,'patStageSchoolProofs',alice.uid),{uid:alice.uid,udise:school1.udise,state:'verified',verifiedBy:alice.uid,verifiedAt:serverTimestamp()}));
 await assert.rejects(request(alice,utr1));
 await seed(db=>setDoc(doc(db,'patStageSchoolProofs',alice.uid),{uid:alice.uid,udise:school2.udise,state:'verified',verifiedBy:reviewer.uid,verifiedAt:serverTimestamp()}));
 await assert.rejects(request(alice,utr1));
 await reviewSchool(alice,school1);
 await request(alice,utr1);await approve(alice);
 await assertSucceeds(setDoc(student(a,alice),validStudent()));
 await seed(db=>updateDoc(doc(db,'patStageSchoolProofs',alice.uid),{state:'revoked'}));
 await assertFails(getDoc(student(a,alice)));
});
test('UTR already used by CCE or PM POSHAN cannot activate PAT, even via reviewer transaction',async()=>{
 for(const ledger of ['ccePaymentRefs','pmPoshanVerifiedPayments']){
   await env.clearFirestore();
   await seed(async db=>{
    await setDoc(doc(db,'patStageConfig','current'),{enabled:true,syntheticOnly:true});
    await setDoc(doc(db,'patStageAdmins',reviewer.uid),{email:reviewer.email});
    await setDoc(doc(db,ledger,utr1),{uid:'demo-other-service',amountINR:299});
   });
   await enroll(alice,school1);await request(alice,utr1);
   await assert.rejects(approve(alice));
   const a=client(alice);
   assert.equal((await getDoc(membership(a,alice))).exists(),false);
   assert.equal((await getDoc(payment(a,alice))).data().status,'pending');
   await seed(async db=>assert.equal((await getDoc(doc(db,'patStageVerifiedPayments',utr1))).exists(),false));
 }
});
test('proof revoked after payment request blocks approval atomically',async()=>{
 await enroll(alice,school1);await request(alice,utr1);
 await seed(db=>updateDoc(doc(db,'patStageSchoolProofs',alice.uid),{state:'revoked'}));
 await assert.rejects(approve(alice));
 assert.equal((await getDoc(membership(client(alice),alice))).exists(),false);
 assert.equal((await getDoc(payment(client(alice),alice))).data().status,'pending');
});
test('authorized school cannot alter trusted question limits; missing limits deny mark edits',async()=>{
 await active(alice,school1,utr1);
 const a=client(alice);
 await assertSucceeds(setDoc(student(a,alice),validStudent()));
 await assertFails(updateDoc(doc(a,'patStageMarkLimits','2'),{marathi:[999]}));
 await seed(db=>deleteDoc(doc(db,'patStageMarkLimits','2')));
 await assertFails(updateDoc(student(a,alice),{'marks.marathi':{absent:false,marks:[4,2,3,2,2,2,3,2,3,2,2,2]},updatedAt:serverTimestamp()}));
});
