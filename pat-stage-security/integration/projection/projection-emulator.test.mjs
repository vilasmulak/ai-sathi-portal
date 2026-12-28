import {before,after,beforeEach,test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {initializeTestEnvironment,assertFails,assertSucceeds} from '@firebase/rules-unit-testing';
import * as fs from 'firebase/firestore';
const {doc,getDoc,getDocs,collection,query,limit,setDoc,updateDoc,deleteDoc}=fs;
import {createProjectionReader} from './projection-reader.mjs';
import {prepareSyntheticProjection,bindSyntheticSchool} from './projection-emulator.mjs';
const projectId='demo-pat-review';
const frag=readFileSync(new URL('../portal-readonly.fragment',import.meta.url),'utf8');
const rules=process.env.PAT_LOCAL_REVIEW_RULES?readFileSync(process.env.PAT_LOCAL_REVIEW_RULES,'utf8'):"rules_version = '2'; service cloud.firestore { match /databases/{database}/documents { "+frag+" } }";
const proc=spawnSync(process.env.PAT_PYTHON||'python3',['-B',fileURLToPath(new URL('./projection.py',import.meta.url)),'--synthetic-plan'],{encoding:'utf8'});
assert.equal(proc.status,0);const plan=JSON.parse(proc.stdout),sid=plan.root.split('/')[1],udise=plan.documents[plan.root].udise,uid='synthetic-owner';
const firstPupil=Object.keys(plan.documents).find(p=>p.includes('/students/'));
let env;
const ref=(db,p)=>doc(db,...p.split('/'));
const seeded=fn=>env.withSecurityRulesDisabled(c=>fn(c.firestore()));
const user=(id=uid,verified=true)=>env.authenticatedContext(id,{email:id+'@example.invalid',email_verified:verified}).firestore();
const intent={schoolId:sid,uid,udise,verifiedOwnership:true,kind:'lifetime'};
const configure=()=>seeded(db=>setDoc(ref(db,'patPortalConfig/current'),{enabled:true,mode:'read-only'}));
before(async()=>{
 if(!/^127\.0\.0\.1:\d+$/.test(process.env.FIRESTORE_EMULATOR_HOST||''))throw Error('Local only');
 env=await initializeTestEnvironment({projectId,firestore:{rules}});
});
after(async()=>env?.cleanup());
beforeEach(async()=>env.clearFirestore());
test('atomic synthetic projection writes exact source allowlist and repeat is no-op',async()=>{
 await seeded(async db=>{
  assert.equal(await prepareSyntheticProjection(db,plan),'prepared');
  for(const [path,data] of Object.entries(plan.documents))assert.deepEqual((await getDoc(ref(db,path))).data(),data);
  assert.equal(await prepareSyntheticProjection(db,plan),'already_prepared');
 });
 await assertFails(getDoc(ref(user(),firstPupil)));
});
test('failed import and partial destination cannot overwrite',async()=>{
 await seeded(async db=>{
  await assert.rejects(prepareSyntheticProjection(db,plan,{failBeforeCommit:true}),/injected failure/);
  assert.equal((await getDoc(ref(db,plan.root))).exists(),false);
  await setDoc(ref(db,firstPupil),{name:'Fictional conflicting row'});
  await assert.rejects(prepareSyntheticProjection(db,plan),/partial destination/);
  assert.deepEqual((await getDoc(ref(db,firstPupil))).data(),{name:'Fictional conflicting row'});
  assert.equal((await getDoc(ref(db,plan.root))).exists(),false);
 });
});
test('prepared data denied until explicit binding and separate switch',async()=>{
 await seeded(db=>prepareSyntheticProjection(db,plan));
 await assertFails(getDoc(ref(user(),firstPupil)));
 await configure();
 await assertFails(getDoc(ref(user(),firstPupil)));
 await seeded(async db=>{
  await assert.rejects(bindSyntheticSchool(db,{...intent,verifiedOwnership:false}),/ownership review/);
  assert.equal(await bindSyntheticSchool(db,intent),'synthetic-bound');
 });
 const db=user();
 await assertSucceeds(getDoc(ref(db,firstPupil)));
 const students=await assertSucceeds(getDocs(query(collection(ref(db,plan.root),'students'),limit(100))));
 assert.equal(students.size,87);
 for(const row of students.docs)assert.deepEqual(row.data(),plan.documents[row.ref.path]);
 await assertFails(getDoc(ref(user('synthetic-other'),firstPupil)));
 await assertFails(getDoc(ref(user(uid,false),firstPupil)));
 await assertFails(updateDoc(ref(db,firstPupil),{name:'forged'}));
 await assertFails(deleteDoc(ref(db,firstPupil)));
 await assertFails(getDoc(ref(db,'patPortalSchoolClaims/'+udise)));
 await assertFails(getDoc(ref(db,'patRestoreRehearsals/'+sid)));
});
test('duplicate UDISE and UID claims rejected, no new records or owner change',async()=>{
 await seeded(async db=>{
  await prepareSyntheticProjection(db,plan);await bindSyntheticSchool(db,intent);
  const other='00000000-0000-0000-0000-000000000099';
  const original=plan.documents[plan.root];
  await setDoc(ref(db,'patPortalSchools/'+other),{...original,schoolId:other});
  await assert.rejects(bindSyntheticSchool(db,{...intent,schoolId:other,uid:'synthetic-other'}),/existing UID, school claim/);
  assert.equal((await getDoc(ref(db,'patPortalBindings/synthetic-other'))).exists(),false);
  assert.equal((await getDoc(ref(db,'patPortalSchools/'+other))).data().state,'prepared');
 });
});
test('annual synthetic grant remains ₹50, config off denies and client cannot self-bind',async()=>{
 await seeded(db=>prepareSyntheticProjection(db,plan));
 await assertFails(setDoc(ref(user(),'patPortalBindings/'+uid),{uid,schoolId:sid,udise,state:'verified'}));
 await seeded(async db=>{
  assert.equal(await bindSyntheticSchool(db,{...intent,kind:'annual'}),'synthetic-bound');
  assert.equal((await getDoc(ref(db,'patPortalMemberships/'+sid))).data().amountINR,50);
 });
 await assertFails(getDoc(ref(user(),firstPupil)));
 await configure();await assertSucceeds(getDoc(ref(user(),firstPupil)));
 await seeded(db=>updateDoc(ref(db,'patPortalConfig/current'),{enabled:false}));
 await assertFails(getDoc(ref(user(),firstPupil)));
});

test('same portal session reads sanitized projection; logout and disabled state fail closed',async()=>{
 await seeded(async db=>{await prepareSyntheticProjection(db,plan);await bindSyntheticSchool(db,intent)});
 await configure();
 const auth={currentUser:{uid,emailVerified:true}};
 const reader=createProjectionReader({auth,sdk:fs,db:user()});
 const view=await reader.load();
 assert.equal(view.kind,'lifetime');assert.equal(view.readOnly,true);assert.equal(view.data.students.length,87);
 assert.equal(view.data.firstStudents.length,1);assert.equal(view.data.headers.length,1);assert.equal(view.data.outcomeLevels.length,1);
 assert.equal(view.data.students.filter(r=>r.subjects.math).length,1);
 assert.equal(view.data.students.filter(r=>r.subjects.eng).length,1);
 auth.currentUser=null;reader.invalidate();assert.equal((await reader.load()).data,null);
});
test('reader rejects inconsistent projection counts, never returns partial student data',async()=>{
 await seeded(async db=>{await prepareSyntheticProjection(db,plan);await bindSyntheticSchool(db,intent);
 await deleteDoc(ref(db,firstPupil))});
 await configure();const reader=createProjectionReader({auth:{currentUser:{uid,emailVerified:true}},sdk:fs,db:user()});
 const view=await reader.load();assert.equal(view.kind,'unavailable');assert.equal(view.data,null);
});
