import {before,after,beforeEach,test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {initializeTestEnvironment,assertFails,assertSucceeds} from '@firebase/rules-unit-testing';
import {doc,getDoc,setDoc,updateDoc,deleteDoc,writeBatch,serverTimestamp,Timestamp} from 'firebase/firestore';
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

const maxima=JSON.parse(readFileSync('mark-limits.synthetic.json','utf8'));
const pupil=(n)=>'00000000-0000-4000-9000-'+String(n).padStart(12,'0');
const marksRef=(d,school,id,subject)=>doc(d,'patPortalSchools',school,'marks_entries',id+'~'+subject);
const student=(d,school,id)=>doc(d,'patPortalSchools',school,'students',id);
function row(id,grade,subject,uid='alice',revision=1,override={}){
 return {studentId:id,grade,subject,academicYear:'2026-27',term:1,revision,marks:maxima[grade][subject].slice(),absent:false,updatedAt:serverTimestamp(),updatedBy:uid,...override};
}
async function seedMarks(){
 await seed(async d=>{
  await updateDoc(ref(d,'patPortalConfig','current'),{marksEnabled:true});
  for(const [school,uid] of [[A,'alice'],[B,'bob']]){
   await setDoc(ref(d,'patPortalMemberships',school),{schoolId:school,kind:'annual',status:'active',amountINR:50,startsAt:Timestamp.fromMillis(Date.now()-DAY),expiresAt:Timestamp.fromMillis(Date.now()+10*DAY)});
   await setDoc(ref(d,'patPortalSchoolWritePermits',school),{schoolId:school,uid,enabled:true,mode:'school-marks-only',academicYear:'2026-27',term:1,startsAt:Timestamp.fromMillis(Date.now()-1000),expiresAt:Timestamp.fromMillis(Date.now()+3600000)});
  }
  for(const [g,lim] of Object.entries(maxima))await setDoc(ref(d,'patPortalMarkLimits',g),Object.fromEntries(Object.entries(lim).map(([subject,arr])=>[subject,Object.fromEntries(arr.map((max,i)=>[String(i),[null,...Array.from({length:max+1},(_,j)=>j)]]))])));
  for(let i=2;i<=8;i++)await setDoc(student(d,A,pupil(i)),{id:pupil(i),grade:i,name:'Fictional Student '+i});
  for(let i=10;i<=19;i++)await setDoc(student(d,A,pupil(i)),{id:pupil(i),grade:7,name:'Fictional Student '+i});
  await setDoc(student(d,B,pupil(90)),{id:pupil(90),grade:7,name:'Second Fictional School'});
 });
}
test('all 21 grade/subject combinations match the live assessment maxima and save independently',async()=>{
 await seedMarks();const d=db('alice');
 for(let g=2;g<=8;g++)for(const subject of ['marathi','math','eng']){
  const r=marksRef(d,A,pupil(g),subject),data=row(pupil(g),g,subject);
  await assertSucceeds(setDoc(r,data));
  assert.deepEqual((await getDoc(r)).data().marks,data.marks);
 }
});
test('two paid schools save their own marks; cross-school and guessed roster or grade denied',async()=>{
 await seedMarks();const a=db('alice'),b=db('bob');
 await assertSucceeds(setDoc(marksRef(a,A,pupil(7),'marathi'),row(pupil(7),7,'marathi')));
 await assertSucceeds(setDoc(marksRef(b,B,pupil(90),'marathi'),row(pupil(90),7,'marathi','bob')));
 await assertFails(getDoc(marksRef(a,B,pupil(90),'marathi')));
 await assertFails(setDoc(marksRef(a,B,pupil(90),'math'),row(pupil(90),7,'math')));
 await assertFails(setDoc(marksRef(a,A,pupil(90),'math'),row(pupil(90),7,'math')));
 await assertFails(setDoc(marksRef(a,A,pupil(7),'math'),row(pupil(7),6,'math')));
});
test('zero, blank and absence are distinct; invalid maxima/type/shape/term rejected',async()=>{
 await seedMarks();const a=db('alice'),s=pupil(7),r=marksRef(a,A,s,'marathi'),lim=maxima[7].marathi;
 for(const override of [{marks:[lim[0]+1,...lim.slice(1)]},{marks:[-1,...lim.slice(1)]},{marks:[0.5,...lim.slice(1)]},{marks:lim.slice(1)},{absent:true},{term:2},{academicYear:'2027-28'},{updatedBy:'bob'},{extra:'no'}])await assertFails(setDoc(r,row(s,7,'marathi','alice',1,override)));
 const blank=[0,null,...lim.slice(2)];await assertSucceeds(setDoc(r,row(s,7,'marathi','alice',1,{marks:blank})));
 assert.deepEqual((await getDoc(r)).data().marks,blank);
 await assertSucceeds(setDoc(r,row(s,7,'marathi','alice',2,{marks:lim.map(()=>null),absent:true})));
 assert.equal((await getDoc(r)).data().absent,true);
});
test('revision prevents stale overwrites; no permanent deletion or mutation of original projection',async()=>{
 await seedMarks();const a=db('alice'),id=pupil(7),r=marksRef(a,A,id,'math');
 await assertSucceeds(setDoc(r,row(id,7,'math')));
 await assertFails(setDoc(r,row(id,7,'math','alice',1)));
 await assertFails(setDoc(r,row(id,7,'math','alice',3)));
 await assertSucceeds(setDoc(r,row(id,7,'math','alice',2,{marks:maxima[7].math.map(()=>0)})));
 await assertFails(deleteDoc(r));await assertFails(updateDoc(student(a,A,id),{grade:8}));assert.equal((await getDoc(student(a,A,id))).data().grade,7);
});
test('global, school, term, membership and permission switches fail closed',async()=>{
 await seedMarks();const a=db('alice'),id=pupil(7),r=marksRef(a,A,id,'eng');
 await seed(d=>updateDoc(ref(d,'patPortalConfig','current'),{marksEnabled:false}));await assertFails(setDoc(r,row(id,7,'eng')));
 await seed(async d=>{await updateDoc(ref(d,'patPortalConfig','current'),{marksEnabled:true});await updateDoc(ref(d,'patPortalSchoolWritePermits',A),{expiresAt:Timestamp.fromMillis(Date.now()-10)});});await assertFails(setDoc(r,row(id,7,'eng')));
 await seed(async d=>{await updateDoc(ref(d,'patPortalSchoolWritePermits',A),{expiresAt:Timestamp.fromMillis(Date.now()+3600000)});await updateDoc(ref(d,'patPortalMemberships',A),{expiresAt:Timestamp.fromMillis(Date.now()-1)});});await assertFails(setDoc(r,row(id,7,'eng')));
 await assertFails(setDoc(ref(a,'patPortalSchoolWritePermits',A),{enabled:true}));
 await assertFails(setDoc(ref(a,'patPortalMarkLimits','7'),{marathi:[999]}));
});
test('eight-row batch save, revoked permit blocks final two rows without changing first eight',async()=>{
 await seedMarks();const a=db('alice'),b=writeBatch(a);
 for(let i=10;i<18;i++)b.set(marksRef(a,A,pupil(i),'marathi'),row(pupil(i),7,'marathi'));
 await assertSucceeds(b.commit());
 await seed(d=>updateDoc(ref(d,'patPortalSchoolWritePermits',A),{enabled:false}));
 const c=writeBatch(a);for(let i=18;i<20;i++)c.set(marksRef(a,A,pupil(i),'marathi'),row(pupil(i),7,'marathi'));
 await assertFails(c.commit());
 for(let i=10;i<20;i++)assert.equal((await getDoc(marksRef(a,A,pupil(i),'marathi'))).exists(),i<18);
 await seed(d=>updateDoc(ref(d,'patPortalSchoolWritePermits',A),{enabled:true}));
 const retry=writeBatch(a);for(let i=18;i<20;i++)retry.set(marksRef(a,A,pupil(i),'marathi'),row(pupil(i),7,'marathi'));
 await assertSucceeds(retry.commit());
 for(let i=10;i<20;i++)assert.equal((await getDoc(marksRef(a,A,pupil(i),'marathi'))).data().revision,1);
});
