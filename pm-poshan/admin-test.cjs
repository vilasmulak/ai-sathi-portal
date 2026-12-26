const assert=require('node:assert/strict'),vm=require('vm'),fs=require('fs')
const code=fs.readFileSync('pm-poshan-admin.html','utf8').split('function expiryDate')[1].split('const field=')[0]
let r={status:'pending',amountINR:299,months:12,utr:'012345678912',requestedAt:{isEqual:()=>true}},old={},duplicate=false,writes=[]
const ctx={auth:{currentUser:{uid:'manager',emailVerified:true}},db:{},doc:(_,k)=>k,serverTimestamp:()=>0,runTransaction:(_,f)=>f({get:k=>({exists:()=>duplicate,data:()=>k==='pmPoshanRequests'?r:old}),set:(k,v)=>writes.push([k,v]),update:(k,v)=>writes.push([k,v])})}
vm.runInNewContext('function expiryDate'+code,ctx)
;(async()=>{
const run=(id='user',ok=true,v=r.utr)=>ctx.decide(id,r,ok,v)
await assert.rejects(run('manager'),/denied/);await assert.rejects(run('user',true,'111111111111'),/invalid/)
duplicate=true;await assert.rejects(run(),/duplicate/);duplicate=false
old={active:true,expiresAt:{toMillis:()=>Date.now()+50000}};await assert.rejects(run(),/active/);old={}
r.status='approved';await assert.rejects(run(),/changed/);r.status='pending'
assert.equal(writes.length,0);await run('user',false);assert.equal(writes.length,1);assert.equal(writes[0][1].status,'declined')
writes=[];await run();assert.equal(writes.length,3);assert.equal(writes[2][1].status,'approved')
assert.equal(ctx.expiryDate(Date.parse('2024-02-29T05:00Z')).toISOString(),'2025-02-28T05:00:00.000Z')
console.log('8 admin checks PASS')
})()
