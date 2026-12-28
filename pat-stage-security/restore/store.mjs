// Create-only Firestore Admin batch for the fixed synthetic rehearsal.
// This code is not a production migration writer; client rules deny everything.
import assert from 'node:assert/strict';
const rootPattern=/^patRestoreRehearsals\/[0-9a-f-]{36}$/;
const sections=new Set(['students','subject_marks','headers','first_students','outcome_levels','payment_requests','membership_ledger','portal_identities']);
export function guardSynthetic(plan){
 if(plan?.format!=='pat-restore-plan-v1'||!rootPattern.test(plan.root)||!plan.documents||typeof plan.documents!=='object')throw Error('Invalid plan');
 const docs=Object.entries(plan.documents),m=plan.documents[plan.root];
 if(docs.length>400||docs.length<2||m?.schema!=='pat-restore-rehearsal-v1'||m?.accessEnabled!==false||m?.state!=='sealed'||m?.sourceSchool?.udise!=='00000000009'||m?.sourceSchool?.name!=='Synthetic School'||m?.sourceSchool?.principal_user!=='synthetic-principal')throw Error('Only fixed fictitious school allowed');
 if(Object.values(m.counts||{}).some(x=>!Number.isInteger(x)||x<0)||m.counts?.students!==87)throw Error('Only fixed synthetic fixture count allowed');
 for(const [path,data] of docs){
  if(Buffer.byteLength(JSON.stringify(data))>700000)throw Error('Document exceeds safe bound');
  if(path===plan.root)continue;
  const parts=path.slice(plan.root.length+1).split('/');
  if(!path.startsWith(plan.root+'/')||parts.length!==2||!sections.has(parts[0])||!Object.hasOwn(data,'source'))throw Error('Invalid target path');
  const row=data.source;
  if(['students','first_students'].includes(parts[0])&&!String(row?.name).startsWith('Synthetic '))throw Error('Real student data refused');
  if(parts[0]==='portal_identities'&&row?.email!=='school@example.invalid')throw Error('Non-synthetic identity refused');
  if(['payment_requests','membership_ledger'].includes(parts[0])&&!String(row?.reference).startsWith('SYNTHETIC-'))throw Error('Non-synthetic receipt refused');
 }
 if(Buffer.byteLength(JSON.stringify(plan.documents))>5000000)throw Error('Batch exceeds safe bound');
}
export async function collect(db,root){
 const result={},ref=db.doc(root);
 const doc=await ref.get();if(doc.exists)result[root]=doc.data();
 for(const col of await ref.listCollections()){
  if(!sections.has(col.id))throw Error('Unexpected collection in destination');
  const rows=await col.get();
  for(const row of rows.docs){if((await row.ref.listCollections()).length)throw Error('Unexpected nested collection in destination');result[row.ref.path]=row.data();if(Object.keys(result).length>400)throw Error('Destination exceeds bound');}
 }
 return result;
}
export async function restoreCreateOnly(db,plan){
 guardSynthetic(plan);
 const existing=await collect(db,plan.root);
 if(Object.keys(existing).length){
  assert.deepEqual(existing,plan.documents,'Destination differs; no overwrite');
  return {status:'already_restored',documents:Object.keys(existing).length};
 }
 const batch=db.batch();
 for(const [path,data] of Object.entries(plan.documents))batch.create(db.doc(path),data);
 await batch.commit();
 const restored=await collect(db,plan.root);
 assert.deepEqual(restored,plan.documents,'Read-back verification failed; no delete or overwrite');
 return {status:'created',documents:Object.keys(restored).length};
}
