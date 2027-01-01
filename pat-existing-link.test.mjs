import test from 'node:test';
import assert from 'node:assert/strict';
import {createLegacyLink,PAT_ORIGIN,memberLabel} from './pat-existing-link.mjs';
const setup=(verified=true,privatePopup=false)=>{
 const u={uid:'fictional-uid',email:'pilot@example.invalid',emailVerified:verified,getIdToken:async()=> 'fictional-test-token'};
 const auth={currentUser:u},nonce='a'.repeat(32),sent=[],states=[];
 const popup={closed:false,close(){this.closed=true},postMessage(data,origin){sent.push({data,origin})}};
 let t=0;
 const c=createLegacyLink({auth,privatePopup,now:()=>t,randomNonce:()=>nonce,openWindow:()=>popup,onState:v=>states.push(v),fetcher:async()=>({ok:true,json:async()=>({linked:true,enrollmentOpen:false,membership:{active:true,lifetime:true}})})});
 const event=(type='AI_SATHI_PAT_LINK_READY',extra={})=>({origin:PAT_ORIGIN,source:popup,data:{type,nonce},...extra});
 return {c,auth,popup,sent,event,states,expire:()=>t=300001};
};
test('verified member can check status, data always disabled',async()=>{const {c}=setup();assert.deepEqual(await c.status(),{kind:'linked',label:'आजीवन सदस्यत्व सक्रिय.',dataEnabled:false})});
test('unverified member denied',async()=>{const {c}=setup(false);assert.equal(c.start(),false);assert.equal((await c.status()).kind,'verify')});
test('only expected origin/source/nonce receive token once',async()=>{const {c,event,sent}=setup();assert.equal(c.start(),true);assert.equal(await c.message(event(undefined,{origin:'https://example.invalid'})),false);assert.equal(await c.message(event(undefined,{source:{}})),false);assert.equal(await c.message(event(undefined,{data:{type:'AI_SATHI_PAT_LINK_READY',nonce:'b'.repeat(32)}})),false);assert.equal(await c.message(event()),true);assert.equal(await c.message(event()),false);assert.equal(sent.length,1);assert.equal(sent[0].origin,PAT_ORIGIN)});
test('expiry stops token exchange',async()=>{const {c,event,expire,sent}=setup();c.start();expire();assert.equal(await c.message(event()),false);assert.equal(sent.length,0)});
test('account switch prevents token exchange',async()=>{const {c,event,auth,sent}=setup();c.start();auth.currentUser={...auth.currentUser,uid:'other'};assert.equal(await c.message(event()),false);assert.equal(sent.length,0)});
test('completion rechecks server; no popup message grants access',async()=>{const {c,event,states}=setup();c.start();assert.equal(await c.message(event('AI_SATHI_PAT_LINK_DONE')),false);await c.message(event());assert.equal(await c.message(event('AI_SATHI_PAT_LINK_DONE')),true);assert.equal(states[0].dataEnabled,false)});
test('membership can never be inferred from absent or inactive result',()=>{assert.equal(memberLabel({linked:true,membership:{registered:true,active:false,lifetime:true}}),'जुने सदस्यत्व सध्या सक्रिय नाही.');assert.equal(memberLabel({linked:false}),'जुने PAT खाते जोडलेले नाही.')});

test('private wall flow uses popup without cross-origin status; completion remains unconfirmed',async()=>{const {c,event,states}=setup(true,true);assert.deepEqual(await c.status(),{kind:'ready',dataEnabled:false});assert.equal(c.start(),true);await c.message(event());await c.message(event('AI_SATHI_PAT_LINK_DONE'));assert.deepEqual(states[0],{kind:'pendingConfirmation',dataEnabled:false})});
