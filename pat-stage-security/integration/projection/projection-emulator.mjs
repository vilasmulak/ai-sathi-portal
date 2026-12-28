// Synthetic local emulator rehearsal only. Never import into a live browser or
// use for production owner approval. No real account lookup, payment or config.
import assert from 'node:assert/strict';
import { doc,runTransaction,getDocsFromServer,collection } from 'firebase/firestore';
const sections=['students','first_students','subject_marks','headers','outcome_levels'];
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const syntheticUdise=/^000000\d{5}$/;
const ensure=(c,m)=>{if(!c)throw Error(m)};
function emulatorOnly(db){
 ensure(/^127\.0\.0\.1:\d+$/.test(process.env.FIRESTORE_EMULATOR_HOST||''),'loopback emulator required');
 ensure(db?.app?.options?.projectId==='demo-pat-review','fixed demo project required');
}
const refs=(db,path)=>doc(db,...path.split('/'));
function rootCheck(p){
 ensure(p?.format==='pat-portal-projection-plan-v1'&&typeof p.root==='string','bad plan');
 const id=p.root.split('/')[1],root=p.documents?.[p.root];
 ensure(p.root==='patPortalSchools/'+id&&uuid.test(id)&&root?.schoolId===id&&syntheticUdise.test(root.udise)&&root.state==='prepared'&&!('ownerUid' in root),'synthetic prepared plan only');
 const paths=Object.keys(p.documents);ensure(paths.length<=400&&paths.length>=1,'document limit');
 const counts=Object.fromEntries(sections.map(s=>[s,0]));
 for(const path of paths){
  if(path===p.root)continue;
  const parts=path.split('/');
  ensure(parts.length===4&&path.startsWith(p.root+'/')&&sections.includes(parts[2])&&parts[3]&&parts[3].length<256,'foreign document path');
  counts[parts[2]]++;
 }
 assert.deepEqual(counts,root.counts);
 return root;
}
export async function prepareSyntheticProjection(db,p,{failBeforeCommit=false}={}){
 emulatorOnly(db);rootCheck(p);
 // All existing documents in each defined projection section must be expected.
 // Only trusted emulator writes are used; no client can insert or delete.
 for(const section of sections){
  const current=await getDocsFromServer(collection(refs(db,p.root),section));
  ensure(current.docs.every(d=>Object.hasOwn(p.documents,d.ref.path)),'unexpected destination document');
 }
 const entries=Object.entries(p.documents);
 return runTransaction(db,async tx=>{
  const existing=await Promise.all(entries.map(([path])=>tx.get(refs(db,path))));
  if(existing.some(s=>s.exists())){
   ensure(existing.every(s=>s.exists()),'partial destination; no overwrite');
   for(let i=0;i<entries.length;i++)assert.deepEqual(existing[i].data(),entries[i][1]);
   return 'already_prepared';
  }
  ensure(!failBeforeCommit,'injected failure before commit');
  for(const [path,data] of entries)tx.set(refs(db,path),data);
  return 'prepared';
 });
}
export async function bindSyntheticSchool(db,{schoolId,uid,udise,verifiedOwnership=false,kind,now=Date.now()}){
 emulatorOnly(db);
 ensure(uuid.test(schoolId)&&/^synthetic-[a-z0-9-]{1,80}$/.test(uid)&&syntheticUdise.test(udise)&&verifiedOwnership===true,'independent synthetic ownership review required');
 ensure(kind==='lifetime'||kind==='annual','explicit synthetic grant required');
 const root=doc(db,'patPortalSchools',schoolId),binding=doc(db,'patPortalBindings',uid),claim=doc(db,'patPortalSchoolClaims',udise),member=doc(db,'patPortalMemberships',schoolId);
 return runTransaction(db,async tx=>{
  const [s,b,c,m]=await Promise.all([tx.get(root),tx.get(binding),tx.get(claim),tx.get(member)]);
  ensure(s.exists()&&s.data().state==='prepared'&&s.data().schoolId===schoolId&&s.data().udise===udise&&!('ownerUid' in s.data()),'prepared school required');
  ensure(!b.exists()&&!c.exists()&&!m.exists(),'existing UID, school claim or membership; stop');
  // The annual synthetic contract uses a verified 365-day window; production
  // renewal must separately calculate and verify calendar-year validity.
  const plan=kind==='lifetime'?{schoolId,status:'active',kind,amountINR:0}:{schoolId,status:'active',kind,amountINR:50,startsAt:new Date(now),expiresAt:new Date(now+365*86400000)};
  tx.set(binding,{uid,schoolId,udise,state:'verified'});
  tx.set(claim,{uid,schoolId,udise});
  tx.set(member,plan);
  tx.update(root,{ownerUid:uid,state:'ready'});
  return 'synthetic-bound';
 });
}
