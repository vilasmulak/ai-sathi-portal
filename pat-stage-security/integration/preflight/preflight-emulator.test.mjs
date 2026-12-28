import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {initializeApp,deleteApp} from 'firebase-admin/app';
import {getAuth} from 'firebase-admin/auth';
import {getFirestore} from 'firebase-admin/firestore';
import {preflight} from './preflight-core.mjs';
const projectId='demo-pat-preflight';
if(!/^127\.0\.0\.1:\d+$/.test(process.env.FIRESTORE_EMULATOR_HOST||'')||!/^127\.0\.0\.1:\d+$/.test(process.env.FIREBASE_AUTH_EMULATOR_HOST||''))throw Error('Local demo Auth and Firestore only');
const result=spawnSync(process.env.PAT_PYTHON||'python3',['-B',fileURLToPath(new URL('./fixture.py',import.meta.url))],{encoding:'utf8'});assert.equal(result.status,0);
const {intent,plans}=JSON.parse(result.stdout);
test('admin read-only preflight verifies actual demo Auth user and Firestore destination; no auto-binding',async()=>{
 const app=initializeApp({projectId},'pat-preflight-emulator'),f=getFirestore(app),auth=getAuth(app);
 try{
  await auth.createUser({uid:intent.uid,email:intent.email,emailVerified:true});
  const db={
   get:async p=>{const s=await f.doc(p).get();return s.exists?s.data():null},
   list:async(p,max)=>{const s=await f.collection(p).limit(max).get();return s.docs.map(d=>({path:d.ref.path,data:d.data()}))}
  };
  const check=()=>preflight({intent,plans,expectedProjectId:projectId,auth,db});
  const r=await check();assert.equal(r.identityMatch,true);assert.equal(r.students,87);
  assert.equal((await f.doc('patPortalBindings/'+intent.uid).get()).exists,false);
  assert.equal((await f.doc(plans.projection.root).get()).exists,false);
  await auth.updateUser(intent.uid,{emailVerified:false});
  await assert.rejects(check(),/IDENTITY_NOT_VERIFIED/);
  await auth.updateUser(intent.uid,{emailVerified:true});
  await f.doc('patPortalSchoolClaims/'+intent.udise).create({uid:'synthetic-other'});
  await assert.rejects(check(),/EXISTING_BINDING_CLAIM_OR_MEMBERSHIP/);
 }finally{await deleteApp(app)}
});
