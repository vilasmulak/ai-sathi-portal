import {test} from 'node:test';import assert from 'node:assert/strict';
import {membershipState,nextAnnualPlan,validateEnrollment,validUtr,yearMs,price,createStageAdapter} from './membership.mjs';
const user={uid:'school-a',email:'a@example.invalid',emailVerified:true},admin={uid:'admin',email:'admin@example.invalid',emailVerified:true},now=1000000000;
test('fixed annual fee, paid year and expired member',()=>{assert.equal(price,50);assert.equal(membershipState({kind:'annual',anchor:now,years:1},now).active,true);assert.equal(membershipState({kind:'annual',anchor:now,years:1},now+yearMs).active,false);});
test('lifetime is free and cannot be renewed',()=>{assert.equal(membershipState({kind:'lifetime'}).price,0);assert.throws(()=>nextAnnualPlan({kind:'lifetime'}));});
test('active renewal preserves anchor; expiry starts new year',()=>{assert.deepEqual(nextAnnualPlan({kind:'annual',anchor:now,years:1},now+1),{anchor:now,years:2});assert.deepEqual(nextAnnualPlan({kind:'annual',anchor:now,years:1},now+yearMs),{anchor:null,years:1});});
test('synthetic school only and verified account required',()=>{assert.equal(validateEnrollment(user,{udise:'00000000001',schoolName:' Demo '}).schoolName,'Demo');assert.throws(()=>validateEnrollment({...user,emailVerified:false},{udise:'00000000001',schoolName:'Demo'}));assert.throws(()=>validateEnrollment(user,{udise:'12345678901',schoolName:'Demo'}));});
test('UTR strict and forged term rejected',()=>{assert.ok(validUtr('123456789012'));assert.ok(!validUtr('01234'));assert.ok(!membershipState({kind:'annual',anchor:now,years:100},now).active);});
function mock(initial={}){
 const map=new Map(Object.entries({ 'patStageConfig/current':{enabled:true,syntheticOnly:true},'patStageEnrollments/school-a':{uid:'school-a',udise:'00000000001'},'patStagePaymentRequests/school-a':{uid:'school-a',udise:'00000000001',utr:'123456789012',amountINR:50,status:'pending'},...initial}));
 const snap=k=>({exists:()=>map.has(k),data:()=>map.get(k)});
 let writes=[];
 const sdk={doc:(_,...parts)=>parts.join('/'),getDoc:async r=>snap(r),serverTimestamp:()=>'<SERVER_TIME>',setDoc:async(r,d)=>{map.set(r,d)},
 runTransaction:async(_,fn)=>{const next=[];const result=await fn({get:async r=>snap(r),set:(r,d)=>next.push(['set',r,d]),update:(r,d)=>next.push(['update',r,d])});for(const [op,r,d]of next)map.set(r,op==='update'?{...map.get(r),...d}:d);writes=next;return result;}};
 return {api:createStageAdapter(sdk,{}),map,get writes(){return writes;}};
}
test('verified approval prepares four atomic writes; no self approval',async()=>{const m=mock();await assert.rejects(m.api.review(user,user.uid,true,true));await assert.rejects(m.api.review(admin,user.uid,true,false));assert.equal(m.writes.length,0);await m.api.review(admin,user.uid,true,true);assert.equal(m.writes.length,4);assert.equal(m.map.get('patStageMemberships/school-a').years,1);assert.equal(m.map.get('patStageVerifiedPayments/123456789012').amountINR,50);});
test('duplicate UTR and duplicate UDISE deny approval before any writes',async()=>{for(const initial of [{'patStageVerifiedPayments/123456789012':{uid:'other'}},{'patStageSchoolClaims/00000000001':{uid:'other'}}]){const m=mock(initial);await assert.rejects(m.api.review(admin,user.uid,true,true));assert.equal(m.writes.length,0);}});
test('decline does not grant membership or create receipt',async()=>{const m=mock();await m.api.review(admin,user.uid,false,false);assert.equal(m.writes.length,1);assert.equal(m.map.get('patStagePaymentRequests/school-a').status,'declined');assert.ok(!m.map.has('patStageMemberships/school-a'));});
test('disabled staging fails closed',async()=>{const m=mock({'patStageConfig/current':{enabled:false,syntheticOnly:true}});await assert.rejects(m.api.review(admin,user.uid,true,true));assert.equal(m.writes.length,0);});

