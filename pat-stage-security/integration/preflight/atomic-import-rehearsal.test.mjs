import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {initializeApp,deleteApp} from 'firebase-admin/app';
import {getAuth} from 'firebase-admin/auth';
import {getFirestore} from 'firebase-admin/firestore';
import {rehearseAtomicSealedImport} from './atomic-import-rehearsal.mjs';
const projectId='demo-pat-preflight';
if(!/^127\.0\.0\.1:\d+$/.test(process.env.FIRESTORE_EMULATOR_HOST||'')||!/^127\.0\.0\.1:\d+$/.test(process.env.FIREBASE_AUTH_EMULATOR_HOST||''))throw Error('LOCAL_EMULATORS_REQUIRED');
const result=spawnSync('python3',['-B',fileURLToPath(new URL('./fixture.py',import.meta.url))],{encoding:'utf8'});assert.equal(result.status,0);
const {intent,plans}=JSON.parse(result.stdout);
const app=initializeApp({projectId},'pat-atomic-import-rehearsal'),firestore=getFirestore(app),auth=getAuth(app);
const go=opts=>rehearseAtomicSealedImport({firestore,auth,intent,plans,...opts});
const get=async p=>{const s=await firestore.doc(p).get();return s.exists?s.data():null};
const all=[...Object.entries(plans.archive.documents),...Object.entries(plans.projection.documents)];
const noAccess=async()=>{assert.equal(await get('patPortalConfig/current'),null);assert.equal(await get('patPortalBindings/'+intent.uid),null);assert.equal(await get('patPortalSchoolClaims/'+intent.udise),null);assert.equal(await get('patPortalMemberships/'+intent.schoolId),null)};
test('atomic dual-root import: fail-closed, exact resume, no grants, conflicts rejected',async()=>{
 try{
  await auth.createUser({uid:intent.uid,email:intent.email,emailVerified:true});
  await assert.rejects(go({failBeforeCommit:true}),/INJECTED_PRECOMMIT_FAILURE/);
  assert.equal(await get(plans.archive.root),null);assert.equal(await get(plans.projection.root),null);
  await auth.updateUser(intent.uid,{emailVerified:false});await assert.rejects(go(),/IDENTITY_NOT_VERIFIED/);await auth.updateUser(intent.uid,{emailVerified:true});
  await firestore.doc('patPortalConfig/current').create({enabled:true});await assert.rejects(go(),/PAT_ACCESS_NOT_DISABLED/);await firestore.doc('patPortalConfig/current').delete();
  const orphan=plans.projection.root+'/students/unexpected-orphan';await firestore.doc(orphan).create({synthetic:true});await assert.rejects(go(),/DESTINATION_CONFLICT_OR_PARTIAL/);await firestore.doc(orphan).delete();
  const old=await go({intent:{...intent,projectId:'ai-sathi-portal'}}).catch(e=>e.message);assert.equal(old,'SYNTHETIC_PROJECT_ONLY');
  const first=await go();assert.deepEqual(first,{status:'prepared',students:87,documents:all.length,writes:all.length,accessEnabled:false});
  const observed=await Promise.all(all.map(async([p,v])=>[await get(p),v]));for(const [value,expected] of observed)assert.deepEqual(value,expected);
  assert.equal((await firestore.collection(plans.projection.root+'/students').get()).size,87);
  await noAccess();
  const repeated=await go();assert.equal(repeated.status,'already-prepared');assert.equal(repeated.writes,0);
  const [p,original]=all.find(([p])=>p.startsWith(plans.projection.root+'/students/'));await firestore.doc(p).update({name:'synthetic conflict'});await assert.rejects(go(),/DESTINATION_CONFLICT_OR_PARTIAL/);assert.equal((await get(p)).name,'synthetic conflict');await firestore.doc(p).set(original);
  await noAccess();console.log(JSON.stringify({students:87,documents:all.length,exactRoundtrip:true,retryWrites:0,productionWrites:0,accessEnabled:false}));
 }finally{await deleteApp(app)}
});
