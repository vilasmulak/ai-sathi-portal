import {before,after,beforeEach,test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {initializeTestEnvironment,assertFails,assertSucceeds} from '@firebase/rules-unit-testing';
import {doc,getDoc,setDoc,updateDoc,writeBatch,serverTimestamp,Timestamp} from 'firebase/firestore';
if(!/^127\.0\.0\.1:\d+$/.test(process.env.FIRESTORE_EMULATOR_HOST||''))throw Error('local emulator only');
let env;
const A='00000000-0000-4000-8000-000000000001',B='00000000-0000-4000-8000-000000000002';
const U='000000000001',V='000000000002',DAY=86400000;
const db=(uid,verified=true)=>env.authenticatedContext(uid,{email:uid+'@example.invalid',email_verified:verified}).firestore();
const ref=(d,col,id)=>doc(d,col,id);
const seed=fn=>env.withSecurityRulesDisabled(c=>fn(c.firestore()));
const roster=(d,s)=>doc(d,'patPortalSchools',s,'students','demo-student');
const receipt=(d,service,id)=>ref(d,{pat:'patPortalVerifiedPayments',cce:'ccePaymentRefs',poshan:'pmPoshanVerifiedPayments'}[service],id);
async function school(d,s,uid,udise){
 await setDoc(ref(d,'patPortalSchools',s),{schoolId:s,ownerUid:uid,udise,state:'ready',schema:'pat-portal-projection-v1'});
 await setDoc(ref(d,'patPortalBindings',uid),{schoolId:s,uid,udise,state:'verified'});
 await setDoc(ref(d,'patPortalSchoolClaims',udise),{schoolId:s,uid,udise});
 await setDoc(roster(d,s),{name:'Fictional Student',grade:7});
}
before(async()=>{env=await initializeTestEnvironment({projectId:'demo-pat-integration',firestore:{rules:readFileSync('firestore.rules','utf8')}})});
after(async()=>env?.cleanup());
beforeEach(async()=>{await env.clearFirestore();await seed(async d=>{
 await setDoc(ref(d,'patPortalConfig','current'),{enabled:true,mode:'school-private',paymentsEnabled:true});
 await setDoc(ref(d,'patDemoAdmins','reviewer'),{});
 await school(d,A,'alice','00000000001');await school(d,B,'bob','00000000002');
})});
const request=(uid,s,id)=>setDoc(ref(db(uid),'patPortalPaymentRequests',s),{schoolId:s,uid,utr:id,amountINR:50,status:'pending',requestedAt:serverTimestamp()});
function addLegacy(batch,d,service,id){
 if(service==='cce')batch.set(receipt(d,service,id),{uid:'demo-cce',approvedAt:serverTimestamp()});
 else batch.set(receipt(d,service,id),{uid:'demo-poshan',amountINR:299,verifiedAt:serverTimestamp()});
}
function addPAT(batch,d,s,uid,id){
 batch.set(receipt(d,'pat',id),{schoolId:s,uid,amountINR:50,approvedAt:serverTimestamp(),approvedBy:'reviewer'});
 batch.set(ref(d,'patPortalMemberships',s),{schoolId:s,kind:'annual',status:'active',amountINR:50,startsAt:serverTimestamp(),expiresAt:Timestamp.fromMillis(Date.now()+365*DAY-10000),lastUtr:id,approvedAt:serverTimestamp()});
 batch.update(ref(d,'patPortalPaymentRequests',s),{status:'approved',reviewedBy:'reviewer',reviewedAt:serverTimestamp()});
}
async function approve(service,id,s=A,uid='alice'){
 const d=db('reviewer'),b=writeBatch(d);
 if(service==='pat')addPAT(b,d,s,uid,id);else addLegacy(b,d,service,id);return b.commit();
}
test('actual PAT paths: paid approval creates receipt, grant and review atomically; separate school denied',async()=>{
 await assertFails(getDoc(roster(db('alice'),A)));await request('alice',A,U);
 await assertSucceeds(approve('pat',U));await assertSucceeds(getDoc(roster(db('alice'),A)));
 await assertFails(getDoc(roster(db('bob'),A)));await assertFails(getDoc(roster(db('alice'),B)));
 await assertFails(getDoc(roster(db('alice',false),A)));
});
for(const first of ['pat','cce','poshan'])for(const second of ['pat','cce','poshan'])if(first!==second)
 test(first+' first; '+second+' cannot reuse same receipt',async()=>{
  if(first==='pat'||second==='pat')await request('alice',A,U);
  await assertSucceeds(approve(first,U));await assertFails(approve(second,U));
  await seed(async d=>assert.equal((await getDoc(receipt(d,second,U))).exists(),false));
  if(second==='pat')await seed(async d=>{assert.equal((await getDoc(ref(d,'patPortalMemberships',A))).exists(),false);assert.equal((await getDoc(ref(d,'patPortalPaymentRequests',A))).data().status,'pending')});
 });
test('same batch PAT+CCE cannot issue two services; neither receipt nor membership written',async()=>{
 await request('alice',A,U);const d=db('reviewer'),b=writeBatch(d);addPAT(b,d,A,'alice',U);addLegacy(b,d,'cce',U);await assertFails(b.commit());
 await seed(async x=>{assert.equal((await getDoc(receipt(x,'pat',U))).exists(),false);assert.equal((await getDoc(receipt(x,'cce',U))).exists(),false);});
});
test('concurrent cross-service payment race: at most one approved',async()=>{
 await request('alice',A,U);const results=await Promise.allSettled([approve('pat',U),approve('poshan',U)]);assert.equal(results.filter(r=>r.status==='fulfilled').length,1);
 await seed(async d=>assert.equal(Number((await getDoc(receipt(d,'pat',U))).exists())+Number((await getDoc(receipt(d,'poshan',U))).exists()),1));
});
test('different UTRs work independently even across services',async()=>{
 await request('alice',A,U);await approve('pat',U);await approve('cce',V);
 await seed(async d=>assert.ok((await getDoc(receipt(d,'pat',U))).exists()&&(await getDoc(receipt(d,'cce',V))).exists()));
});
test('payment, ownership, lifetime and public gate fail closed',async()=>{
 await assertFails(request('bob',A,U));await assertFails(setDoc(ref(db('alice'),'patPortalSchoolClaims','00000000002'),{schoolId:A,uid:'alice',udise:'00000000002'}));
 await seed(d=>setDoc(ref(d,'patPortalMemberships',A),{schoolId:A,kind:'lifetime',status:'active',amountINR:0}));
 await assertSucceeds(getDoc(roster(db('alice'),A)));await assertFails(request('alice',A,U));
 await seed(d=>updateDoc(ref(d,'patPortalConfig','current'),{enabled:false}));await assertFails(getDoc(roster(db('alice'),A)));
});
test('approval denies revoked claim and disabled payments; no membership',async()=>{
 await request('alice',A,U);await seed(d=>updateDoc(ref(d,'patPortalSchoolClaims','00000000001'),{uid:'revoked'}));await assertFails(approve('pat',U));
 await seed(async d=>{await updateDoc(ref(d,'patPortalSchoolClaims','00000000001'),{uid:'alice'});await updateDoc(ref(d,'patPortalConfig','current'),{paymentsEnabled:false});});await assertFails(approve('pat',U));
 await seed(async d=>assert.equal((await getDoc(ref(d,'patPortalMemberships',A))).exists(),false));
});
