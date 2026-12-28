import {before,after,beforeEach,test} from 'node:test';
import {readFileSync} from 'node:fs';
import {initializeTestEnvironment,assertFails,assertSucceeds} from '@firebase/rules-unit-testing';
import {doc,getDoc,getDocs,collection,query,limit,setDoc,updateDoc,deleteDoc,Timestamp} from 'firebase/firestore';
const projectId='demo-pat-integration',fragment=readFileSync(new URL('./portal-readonly.fragment',import.meta.url),'utf8');
const rules="rules_version = '2'; service cloud.firestore { match /databases/{database}/documents { "+fragment+" } }";
const a='synthetic-a',b='synthetic-b',one='00000000-0000-4000-8000-000000000001',two='00000000-0000-4000-8000-000000000002';
let env;
const client=(uid,verified=true)=>env.authenticatedContext(uid,{email:uid+'@example.invalid',email_verified:verified}).firestore();
const ref=(db,...path)=>doc(db,...path);
const pupil=(db,id=one)=>ref(db,'patPortalSchools',id,'students','fictional-1');
const plan=(db,id=one)=>ref(db,'patPortalMemberships',id);
const config=db=>ref(db,'patPortalConfig','current');
const binding=(db,uid=a)=>ref(db,'patPortalBindings',uid);
const uidSchool=(db,id=one)=>ref(db,'patPortalSchools',id);
const archive=db=>ref(db,'patRestoreRehearsals',one,'students','fictional-1');
const annual=id=>({schoolId:id,status:'active',kind:'annual',amountINR:50,startsAt:Timestamp.fromMillis(Date.now()-86400000),expiresAt:Timestamp.fromMillis(Date.now()+86400000)});
const seed=fn=>env.withSecurityRulesDisabled(c=>fn(c.firestore()));
before(async()=>{
 if(!/^127\.0\.0\.1:\d+$/.test(process.env.FIRESTORE_EMULATOR_HOST||''))throw Error('Local emulator only');
 env=await initializeTestEnvironment({projectId,firestore:{rules}});
});
after(async()=>env?.cleanup());
beforeEach(async()=>{
 await env.clearFirestore();
 await seed(async db=>{
  await setDoc(config(db),{enabled:true,mode:'read-only'});
  for(const [uid,id,udise] of [[a,one,'00000000001'],[b,two,'00000000002']]){
   await setDoc(binding(db,uid),{uid,schoolId:id,udise,state:'verified'});
   await setDoc(uidSchool(db,id),{schoolId:id,ownerUid:uid,udise,state:'ready'});
   await setDoc(plan(db,id),annual(id));
   await setDoc(pupil(db,id),{name:'Fictional pupil',grade:2});
   await setDoc(ref(db,'patPortalSchools',id,'payment_requests','fake'),{private:true});
  }
  await setDoc(archive(db),{source:'fictional raw row'});
  await setDoc(ref(db,'cceSubscriptions',a),{active:true});
  await setDoc(ref(db,'pmPoshanSubscriptions',a),{active:true});
 });
});
test('guest and unverified cannot read configuration or school',async()=>{
 for(const db of [env.unauthenticatedContext().firestore(),client(a,false)]){
  await assertFails(getDoc(config(db)));await assertFails(getDoc(pupil(db)));
 }
});
test('verified annual and lifetime accounts can only read own bounded projections',async()=>{
 const db=client(a),other=client(b);
 await assertSucceeds(getDoc(config(db)));await assertSucceeds(getDoc(binding(db)));
 await assertSucceeds(getDoc(uidSchool(db)));await assertSucceeds(getDoc(plan(db)));await assertSucceeds(getDoc(pupil(db)));
 await assertSucceeds(getDocs(query(collection(db,'patPortalSchools',one,'students'),limit(500))));
 await assertFails(getDocs(collection(db,'patPortalSchools',one,'students')));
 await assertFails(getDocs(query(collection(db,'patPortalSchools',one,'students'),limit(501))));
 await assertFails(getDoc(binding(db,b)));await assertFails(getDoc(pupil(db,two)));
 await assertFails(getDoc(plan(other,one)));await assertFails(getDoc(pupil(other,one)));
 await seed(db=>setDoc(plan(db,two),{schoolId:two,status:'active',kind:'lifetime',amountINR:0}));
 await assertSucceeds(getDoc(pupil(other,two)));
});
test('pending, revoked, expired and invalid money cannot read students',async()=>{
 const db=client(a);
 for(const m of [{...annual(one),status:'pending'},{...annual(one),status:'revoked'},{...annual(one),expiresAt:Timestamp.fromMillis(Date.now()-1)},{...annual(one),amountINR:1},{schoolId:one,status:'active',kind:'lifetime',amountINR:50}]){
  await seed(db=>setDoc(plan(db),m));await assertFails(getDoc(pupil(db)));
 }
});
test('disabled, missing config, broken linkage and missing school fail closed',async()=>{
 const db=client(a);
 await seed(db=>updateDoc(config(db),{enabled:false}));await assertFails(getDoc(pupil(db)));
 await seed(db=>deleteDoc(config(db)));await assertFails(getDoc(pupil(db)));
 await seed(db=>setDoc(config(db),{enabled:true,mode:'read-only'}));
 await seed(db=>updateDoc(binding(db),{schoolId:two}));await assertFails(getDoc(pupil(db,two)));
 await seed(db=>updateDoc(binding(db),{schoolId:one}));await seed(db=>deleteDoc(uidSchool(db)));await assertFails(getDoc(pupil(db)));
});
test('no client writes, membership edits or raw restore/financial reads even for owner',async()=>{
 const db=client(a);
 await assertFails(updateDoc(config(db),{enabled:true}));await assertFails(updateDoc(binding(db),{schoolId:two}));
 await assertFails(updateDoc(plan(db),{kind:'lifetime',amountINR:0}));await assertFails(updateDoc(uidSchool(db),{ownerUid:b}));
 await assertFails(updateDoc(pupil(db),{name:'change'}));await assertFails(deleteDoc(pupil(db)));
 await assertFails(setDoc(ref(db,'patPortalSchools',one,'students','new'),{name:'new'}));
 await assertFails(getDoc(archive(db)));await assertFails(getDoc(ref(db,'patPortalSchools',one,'payment_requests','fake')));
 await assertFails(getDocs(collection(db,'patPortalBindings')));
});
