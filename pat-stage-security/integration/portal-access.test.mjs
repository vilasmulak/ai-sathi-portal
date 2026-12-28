import test from 'node:test';
import assert from 'node:assert/strict';
import {createPortalAccess,checkPlan,firebaseServerReader} from './portal-access.mjs';
const id='00000000-0000-4000-8000-000000000001',uid='synthetic-a',udise='00000000001',now=Date.parse('2026-12-28T00:00:00Z');
const ts=x=>({toMillis:()=>x});
const annual={schoolId:id,status:'active',kind:'annual',amountINR:50,startsAt:ts(now-1000),expiresAt:ts(now+1000)};
const lifetime={schoolId:id,status:'active',kind:'lifetime',amountINR:0};
function setup(changes={}){
 const auth={currentUser:{uid,emailVerified:true}};
 const paths={'patPortalConfig/current':{enabled:true,mode:'read-only'},['patPortalBindings/'+uid]:{uid,schoolId:id,udise,state:'verified'},['patPortalSchools/'+id]:{schoolId:id,ownerUid:uid,udise,state:'ready'},['patPortalMemberships/'+id]:annual,...changes};
 const calls=[];
 const access=createPortalAccess({auth,now:()=>now,readFromServer:async p=>{calls.push(p.join('/'));return paths[p.join('/')]??null}});
 return {auth,access,calls,paths};
}
test('guest and unverified do not touch Firestore',async()=>{
 const s=setup();s.auth.currentUser=null;assert.equal((await s.access.check()).kind,'login-required');
 s.auth.currentUser={uid,emailVerified:false};assert.equal((await s.access.check()).kind,'verification-required');assert.deepEqual(s.calls,[]);
});
test('disabled config and absent binding stop before school reads',async()=>{
 const s=setup({'patPortalConfig/current':{enabled:false,mode:'read-only'}});assert.equal((await s.access.check()).kind,'disabled');assert.equal(s.calls.length,1);
 const t=setup({['patPortalBindings/'+uid]:null});assert.equal((await t.access.check()).kind,'not-linked');assert.equal(t.calls.length,2);
});
test('active annual and trusted lifetime, no second login',async()=>{
 const s=setup();assert.deepEqual(await s.access.check(),{kind:'annual',active:true,price:50,expiresAt:now+1000,schoolId:id,readOnly:true});
 const t=setup({['patPortalMemberships/'+id]:lifetime});assert.deepEqual(await t.access.check(),{kind:'lifetime',active:true,price:0,schoolId:id,readOnly:true});
});
test('profile fields and fake role cannot replace trusted binding',async()=>{
 const s=setup({['patPortalBindings/'+uid]:null});Object.assign(s.auth.currentUser,{admin:true,udise,lifetime:true});
 assert.equal((await s.access.check()).kind,'not-linked');assert.equal(s.calls.some(x=>x.startsWith('users/')||x.startsWith('schools/')),false);
});
test('mismatched binding, path injection and mismatched school owner fail',async()=>{
 for(const b of [{uid:'other',schoolId:id,udise,state:'verified'},{uid,schoolId:'../other',udise,state:'verified'},{uid,schoolId:id,udise,state:'revoked'}]){
  assert.equal((await setup({['patPortalBindings/'+uid]:b}).access.check()).kind,'invalid-link');
 }
 assert.equal((await setup({['patPortalSchools/'+id]:{schoolId:id,ownerUid:'other',udise,state:'ready'}}).access.check()).kind,'school-unavailable');
});
test('pending, expired, declined, revoked, wrong fee, future and malformed timestamp fail closed',()=>{
 for(const [plan,kind] of [[null,'no-membership'],[{...annual,status:'pending'},'pending'],[{...annual,status:'declined'},'declined'],[{...annual,status:'revoked'},'revoked'],[{...annual,expiresAt:ts(now)},'expired'],[{...annual,startsAt:ts(now+1)},'not-started'],[{...annual,amountINR:1},'invalid-membership'],[{...lifetime,amountINR:50},'invalid-membership'],[{...annual,expiresAt:now+1000},'invalid-membership'],[{...annual,schoolId:'other'},'invalid-membership']]){
  const v=checkPlan(plan,id,now);assert.equal(v.kind,kind);assert.equal(v.active,false);
 }
});
test('network failure, logout or new session before promise resolution fails closed',async()=>{
 for(const change of ['failure','logout','replace','invalidate']){
  const auth={currentUser:{uid,emailVerified:true}};let resolve;
  const s=createPortalAccess({auth,readFromServer:()=>change==='failure'?Promise.reject(Error('offline')):new Promise(r=>resolve=r)});
  const pending=s.check();
  if(change==='logout')auth.currentUser=null;
  if(change==='replace')auth.currentUser={uid,emailVerified:true};
  if(change==='invalidate')s.invalidate();
  resolve?.({enabled:true,mode:'read-only'});
  assert.equal((await pending).kind,change==='failure'?'unavailable':'session-changed');
 }
});
test('adapter strictly uses server and returns missing rather than local cache',async()=>{
 const calls=[];
 const reader=firebaseServerReader({doc:(_db,...p)=>p,getDocFromServer:async p=>{calls.push(p);return {exists:()=>false}},getDoc:()=>{throw Error('cache forbidden')}},{});
 assert.equal(await reader(['patPortalConfig','current']),null);assert.deepEqual(calls,[['patPortalConfig','current']]);
});
