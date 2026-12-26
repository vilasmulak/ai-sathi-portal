const vm=require('vm'),assert=require('assert').strict
const src=require('fs').readFileSync('pm-poshan.html','utf8').split('<script type="module">')[1].split('</script>')[0].replace(/^import .*$/gm,'')
async function check(mode){
 const nodes={},el=id=>nodes[id]??={hidden:true},auth={currentUser:{uid:'test',emailVerified:true,email:'mock@example.invalid'}}
 let login,watch,save,requests=0,reads=0,rev=0,redirect
 let pass={active:mode==='paid',expiresAt:{toMillis:()=>Date.now()+(mode==='expired'?-1:60000)}}
 let role=mode==='owner'?{email:auth.currentUser.email}:undefined
 if(['demo','expiredDemo'].includes(mode))pass={trial:true,startsAt:{toMillis:()=>Date.now()-(mode==='demo'?6:7)*86400000}}
 if(mode==='new')pass=undefined
 const snap=k=>({exists:()=>!!pass,data:()=>k.startsWith('pmPoshanAdmins')?role:k.startsWith('pmPoshanSubscriptions')?(mode==='none'?undefined:pass):k.startsWith('pmPoshanRequests')?{status:mode}:k.startsWith('pmPoshanTemplates')?{workbook:{toUint8Array:()=>new Uint8Array([1])}}:{rev}})
 const c={console:{error(){}},document:{addEventListener(){},getElementById:el,querySelectorAll:()=>[]},message(){},initializeApp(){},getAuth:()=>auth,getFirestore(){},clearTimeout(){},setTimeout(){},location:{replace:x=>redirect=x,reload(){}},doc:(_, ...p)=>p.join('/'),onAuthStateChanged:(_,f)=>login=f,onSnapshot:(_,f)=>{watch=f;return ()=>{}},getDocFromServer:async k=>{if(mode==='error')throw Error();if(k.startsWith('users/')||k.startsWith('pmPoshanTemplates'))reads++;return snap(k)},serverTimestamp:()=>1,runTransaction:(_,f)=>f({get:snap,set(k,v){if(k==='pmPoshanSubscriptions/test'){assert(v.trial);assert(!pass);pass=v;requests++}else if(k==='pmPoshanRequests/test'){assert.equal(v.status,'pending');assert.equal(v.amountINR,299);assert.equal(v.months,12);assert.equal(v.utr,'123456789012');requests++}else{assert.equal(k,'users/test/pmPoshan/workbook2026');rev=v.rev}}}),start:async(b,d,f)=>{save=f;el('app').hidden=false}}
 vm.runInNewContext(src,c)
 await login(mode==='guest'?null:auth.currentUser)

 if(mode==='new'){
  assert(!el('demo').hidden);await el('demo').onclick();await el('demo').onclick();assert.equal(requests,1)
 }else if(mode==='expiredDemo'){
  assert(el('demo').hidden);assert.equal(reads,0);assert(!save);assert(!el('payPanel').hidden)
 }else{
  assert.equal(reads,2);assert(el('validUntil').textContent.includes(mode==='owner'?'आजीवन':'डेमो'))
  assert.equal(el('adminLink').hidden,mode!=='owner')
  await save({});assert.equal(rev,1)
  role=undefined;pass=undefined;await assert.rejects(save({}));assert.equal(rev,1)
 }
 console.log(mode,'PASS')
}
;(async()=>{for(let m of ['new','demo','expiredDemo','owner'])await check(m)})()
