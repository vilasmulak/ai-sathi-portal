const vm=require('vm'),assert=require('assert').strict
const src=require('fs').readFileSync('pm-poshan.html','utf8').split('<script type="module">')[1].split('</script>')[0].replace(/^import .*$/gm,'')
async function check(mode){
 const nodes={},el=id=>nodes[id]??={hidden:true},auth={currentUser:{uid:'test'}}
 let login,watch,save,requests=0,reads=0,rev=0,redirect
 let pass={active:mode==='paid',expiresAt:{toMillis:()=>Date.now()+(mode==='expired'?-1:60000)}}
 const snap=k=>({data:()=>k.startsWith('pmPoshanSubscriptions')?(mode==='none'?undefined:pass):k.startsWith('pmPoshanRequests')?{status:mode}:k.startsWith('pmPoshanTemplates')?{workbook:{toUint8Array:()=>new Uint8Array([1])}}:{rev}})
 const c={console:{error(){}},document:{addEventListener(){},getElementById:el,querySelectorAll:()=>[]},message(){},initializeApp(){},getAuth:()=>auth,getFirestore(){},clearTimeout(){},setTimeout(){},location:{replace:x=>redirect=x,reload(){}},doc:(_, ...p)=>p.join('/'),onAuthStateChanged:(_,f)=>login=f,onSnapshot:(_,f)=>{watch=f;return ()=>{}},getDocFromServer:async k=>{if(mode==='error')throw Error();if(k.startsWith('users/')||k.startsWith('pmPoshanTemplates'))reads++;return snap(k)},serverTimestamp:()=>1,runTransaction:(_,f)=>f({get:snap,set(k,v){if(k==='pmPoshanRequests/test'){assert.equal(v.status,'pending');assert.equal(v.amountINR,299);assert.equal(v.months,12);assert.equal(v.utr,'123456789012');requests++}else{assert.equal(k,'users/test/pmPoshan/workbook2026');rev=v.rev}}}),start:async(b,d,f)=>{save=f;el('app').hidden=false}}
 vm.runInNewContext(src,c)
 await login(mode==='guest'?null:auth.currentUser)
 if(mode==='guest')assert.equal(redirect,'login.html?next=pm-poshan.html')
 else if(mode==='paid'){
  assert(el('validUntil').textContent.includes('सक्रिय'));assert.equal(reads,2);await save({});assert.equal(rev,1)
  pass.active=false;await assert.rejects(save({}));watch({...snap('pmPoshanSubscriptions'),metadata:{fromCache:false}});assert(el('app').hidden);assert.equal(rev,1)
 }else{
  assert.equal(reads,0);assert(!save);assert.equal(el('preview').hidden,false);
  if(mode==='expired')assert(el('request').textContent.includes('नूतनीकरण'))
  if(mode==='declined')assert(el('requestStatus').textContent.includes('मंजूर झाली नाही'))
  if(['pending','error'].includes(mode)){assert(el('request').disabled);assert.equal(requests,0)}
  else{
   assert(!el('payPanel').hidden);el('utr').value='1234';await el('request').onclick();assert.equal(requests,0)
   el('utr').value='१२३४५६७८९०१२';await el('request').onclick();await el('request').onclick();assert.equal(requests,1);assert(el('payPanel').hidden)
  }
 }
 console.log(mode,'PASS')
}
;(async()=>{for(let m of ['guest','none','inactive','expired','error','pending','declined','paid'])await check(m)})()
