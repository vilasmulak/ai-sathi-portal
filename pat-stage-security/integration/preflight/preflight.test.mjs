import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {preflight} from './preflight-core.mjs';
const raw=spawnSync(process.env.PAT_PYTHON||'python3',['-B',fileURLToPath(new URL('./fixture.py',import.meta.url))],{encoding:'utf8'});assert.equal(raw.status,0);
const input=JSON.parse(raw.stdout),expectedProjectId='demo-pat-preflight';
const {intent,plans}=input;
const identity={uid:intent.uid,email:intent.email,emailVerified:true,disabled:false};
function setup({user=identity,docs={},i=intent,p=plans}={}){
 const calls=[];
 return {calls,run:()=>preflight({intent:i,plans:p,expectedProjectId,auth:{getUser:async uid=>{calls.push('auth');return user}},db:{get:async path=>{calls.push('read');return docs[path]??null},list:async path=>{calls.push('list');return Object.keys(docs).filter(k=>k.startsWith(path+'/')&&k.split('/').length===4).map(k=>({path:k,data:docs[k]}))}}})};
}
test('valid verified account plus empty destination returns read-only, not ready for approval',async()=>{
 const r=await setup().run();assert.equal(r.students,87);assert.equal(r.archiveState,'empty');assert.equal(r.projectionState,'empty');assert.equal(r.productionWrites,0);assert.equal(r.identityMatch,true);assert.equal(r.schoolOwnershipIndependentReviewStillRequired,true);assert.equal(r.readyForOwnerApproval,false);
});
test('wrong UID, email, unverified or disabled account stops before Firestore',async()=>{
 for(const user of [{...identity,uid:'synthetic-other'},{...identity,email:'other@example.invalid'},{...identity,emailVerified:false},{...identity,disabled:true}]){
  const s=setup({user});await assert.rejects(s.run(),/IDENTITY_NOT_VERIFIED/);assert.deepEqual(s.calls,['auth']);
 }
});
test('wrong project, unapproved intent mutation and wrong fingerprint rejected before reads',async()=>{
 for(const i of [{...intent,projectId:'other'},{...intent,productionWriteApproved:true},{...intent,sourceDigest:'a'.repeat(64)}]){
  const s=setup({i});await assert.rejects(s.run());assert.deepEqual(s.calls,[]);
 }
});
test('active access or existing UID, claim or membership prevents import',async()=>{
 for(const docs of [{'patPortalConfig/current':{enabled:true}},{['patPortalBindings/'+intent.uid]:{}},{['patPortalSchoolClaims/'+intent.udise]:{}},{['patPortalMemberships/'+intent.schoolId]:{}}])await assert.rejects(setup({docs}).run());
});
test('exact prepared destination accepted without write, partial or conflicting namespace blocked',async()=>{
 const docs={...plans.archive.documents,...plans.projection.documents};
 const r=await setup({docs}).run();assert.equal(r.archiveState,'exact-prepared');assert.equal(r.projectionState,'exact-prepared');
 const p={...docs};delete p[plans.projection.root];await assert.rejects(setup({docs:p}).run(),/DESTINATION_CONFLICT_OR_PARTIAL/);
 const q={...docs,[plans.projection.root+'/students/foreign']:{}};await assert.rejects(setup({docs:q}).run(),/DESTINATION_CONFLICT_OR_PARTIAL/);
});
test('projection owner mutation and cross-service path rejected',async()=>{
 const p=structuredClone(plans);p.projection.documents[p.projection.root].ownerUid=intent.uid;
 await assert.rejects(setup({p}).run(),/UNAPPROVED_PROJECTION_OWNER/);
 const q=structuredClone(plans);q.projection.documents['users/other']={};
 await assert.rejects(setup({p:q}).run(),/FOREIGN_PATH/);
});
