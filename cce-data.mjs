// Adapter for the original 134.0 API contract. All paths are derived from verified auth.uid.
export function makeCCEApi({S, db, auth, uid, isActive}) {
 const {doc,collection,getDocFromServer,getDocsFromServer,runTransaction}=S;
 const fail=(status,message)=>Object.assign(Error(message),{status});
 const reply=(value,status=200)=>new Response(JSON.stringify(value),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
 const own=()=>{if(auth.currentUser?.uid!==uid||!isActive()) throw fail(401,'Access unavailable')};
 const validKey=k=>typeof k==='string'&&/^[1-8]-[1-9][0-9]{0,3}$/.test(k);
 const stable=v=>JSON.stringify(v,(_k,x)=>x&&typeof x==='object'&&!Array.isArray(x)?Object.fromEntries(Object.keys(x).sort().map(k=>[k,x[k]])):x);
 const rev=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,'0')).join('');
 const recordOk=d=>d&&typeof d==='object'&&!Array.isArray(d)&&!Object.hasOwn(d,'_cceDeleted')&&Array.isArray(d.p)&&typeof d.p[0]==='string'&&JSON.stringify(d).length<=150000;
 const profileOk=p=>p&&Array.isArray(p.fields)&&p.fields.length===8&&p.fields.every(f=>typeof f==='string'&&f.length<=300)&&p.fields[0].trim()&&(!p.fields[1].trim()||/^\d{11}$/.test(p.fields[1].trim()))&&typeof p.logo==='string'&&p.logo.length<=340000&&(!p.logo||/^data:image\/(png|jpeg);base64,[A-Za-z0-9+/]+={0,2}$/.test(p.logo));
 const profileState=s=>s?{revision:s.revision,profile:s.deleted?null:JSON.parse(s.data),deleted:s.deleted}:{revision:0,profile:null,deleted:false};
 async function records(method,headers,b){
  const year=headers.get('X-CCE-Year')||'2026';if(!/^20[2-9][0-9]$/.test(year))throw fail(400,'Invalid year');
  const path=['cceSchools',uid,'years',year,'records'];
  if(method==='GET'){
   const snap=await getDocsFromServer(collection(db,...path));own();
   const records={},deletedKeys=[],revisions={};for(const d of snap.docs){if(!validKey(d.id))continue;const val=d.data();if(val.deleted)deletedKeys.push(d.id);else{records[d.id]=JSON.parse(val.data);revisions[d.id]=val.revision}}
   return headers.get('X-CCE-Sync')==='1'?{records,deletedKeys,revisions}:records;
  }
  if(b.action==='deleteStudents'){
   const entries=b.entries,c=String(b.class||'');
   if(b.confirmDelete!==true||!(/^[1-8]$/).test(c)||!Array.isArray(entries)||entries.length<1||entries.length>400||entries.some(e=>!e||!validKey(e.key)||!e.key.startsWith(c+'-')||!(/^[a-f0-9]{32}$/).test(e.revision))||new Set(entries.map(e=>e.key)).size!==entries.length)throw fail(400,'Invalid deletion selection: max 400');
   await runTransaction(db,async tx=>{
    own();const refs=entries.map(e=>doc(db,...path,e.key)),snaps=await Promise.all(refs.map(r=>tx.get(r)));
    if(snaps.some((s,i)=>!s.exists()||s.data().deleted||s.data().revision!==entries[i].revision))throw fail(409,'Selection changed');
    own();refs.forEach(r=>tx.set(r,{data:'{}',deleted:true,revision:rev()}));
   });return {ok:true,deletedKeys:entries.map(e=>e.key)};
  }
  if(!validKey(b.key)||!recordOk(b.data))throw fail(400,'Invalid record');
  if(b.insertOnly!==true&&b.expectedData===undefined)throw fail(428,'Safe save requires baseline');
  if(b.insertOnly!==true&&!recordOk(b.expectedData))throw fail(400,'Invalid baseline');
  const ref=doc(db,...path,b.key);
  await runTransaction(db,async tx=>{
   own();const snap=await tx.get(ref),p=snap.data();
   if(b.insertOnly===true){if(p&&!p.deleted)throw fail(409,'Record exists')}
   else if(!p||p.deleted||stable(JSON.parse(p.data))!==stable(b.expectedData))throw fail(409,'Record changed');
   own();tx.set(ref,{data:JSON.stringify(b.data),revision:rev(),deleted:false});
  });return {ok:true};
 }
 async function profile(method,b){
  const ref=doc(db,'cceSchools',uid,'meta','profile');
  if(method==='GET'){const x=await getDocFromServer(ref);own();return profileState(x.data())}
  if(!Number.isInteger(b.expectedRevision)||b.expectedRevision<0||!['save','delete'].includes(b.action))throw fail(400,'Invalid profile operation');
  const deleting=b.action==='delete';
  if(deleting?b.confirmDelete!==true:!profileOk(b.profile))throw fail(400,'Invalid profile');
  return runTransaction(db,async tx=>{
   own();const p=profileState((await tx.get(ref)).data());
   if(p.revision!==b.expectedRevision)throw fail(409,'Profile changed');
   const old=p.profile||{fields:Array(8).fill(''),logo:''};
   const data=deleting?{}:{fields:b.profile.fields.map((v,i)=>v.trim()||old.fields[i]||''),logo:b.removeLogo===true?'':b.profile.logo||old.logo||''};
   const result={revision:p.revision+1,deleted:deleting,data:JSON.stringify(data)};own();tx.set(ref,result);return profileState(result);
  });
 }
 async function bank(method,b){
  const path=['cceSchools',uid,'bank'];
  if(method==='GET'){const s=await getDocsFromServer(collection(db,...path));own();return Object.fromEntries(s.docs.map(d=>[d.id,d.data().notes]))}
  if(typeof b.key!=='string'||!(/^[1-8]-(?:[0-9]|1[0-2])$/).test(b.key)||!Array.isArray(b.notes)||b.notes.length>2000||b.notes.some(n=>typeof n!=='string'||n.length>1000)||JSON.stringify(b.notes).length>150000)throw fail(400,'Invalid notes');
  own();await runTransaction(db,async tx=>{own();tx.set(doc(db,...path,b.key),{notes:b.notes})});return {ok:true};
 }
 return async (url,opts={})=>{try{
  own();const method=(opts.method||'GET').toUpperCase();if(!['GET','POST'].includes(method))throw fail(405,'Method not allowed');
  const body=method==='POST'?JSON.parse(opts.body||'{}'):{};
  if(!body||typeof body!=='object'||Array.isArray(body))throw fail(400,'Invalid body');
  const result=url==='/api/records'?await records(method,new Headers(opts.headers||{}),body):url==='/api/profile'?await profile(method,body):url==='/api/bank'?await bank(method,body):(()=>{throw fail(404,'Unknown API')})();
  own();return reply(result);
 }catch(e){return reply({error:e.status?e.message:'Access denied or unavailable'},e.status||(e.code==='permission-denied'?403:503))}};
}
