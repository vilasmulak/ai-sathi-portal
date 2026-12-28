// Local synthetic rehearsal only. No production entry point or credentials.
import {preflight} from './preflight-core.mjs';
const DEMO='demo-pat-preflight';
const check=(ok,msg)=>{if(!ok)throw Error(msg)};
export async function rehearseAtomicSealedImport({firestore,auth,intent,plans,failBeforeCommit=false}) {
 check(/^127\.0\.0\.1:\d+$/.test(process.env.FIRESTORE_EMULATOR_HOST||'')&&/^127\.0\.0\.1:\d+$/.test(process.env.FIREBASE_AUTH_EMULATOR_HOST||''),'LOCAL_EMULATORS_REQUIRED');
 check(firestore.projectId===DEMO&&auth.app.options.projectId===DEMO&&intent.projectId===DEMO&&intent.uid==='synthetic-owner'&&intent.email==='owner@example.invalid'&&/^000000\d{5}$/.test(intent.udise),'SYNTHETIC_PROJECT_ONLY');
 const entries=[...Object.entries(plans.archive.documents),...Object.entries(plans.projection.documents)];
 check(entries.length<=400&&new Set(entries.map(([p])=>p)).size===entries.length&&Buffer.byteLength(JSON.stringify(entries),'utf8')<=6_000_000,'ATOMIC_BOUNDS_EXCEEDED');
 // The complete destination check runs inside the same transaction as creates.
 // Query reads detect orphan rows in each allowed section. No overwriting, binding,
 // memberships, configuration, or other collections are ever written here.
 return firestore.runTransaction(async tx=>{
  const db={get:async p=>{const s=await tx.get(firestore.doc(p));return s.exists?s.data():null},list:async(p,max)=>{const s=await tx.get(firestore.collection(p).limit(max));return s.docs.map(d=>({path:d.ref.path,data:d.data()}))}};
  const proof=await preflight({intent,plans,expectedProjectId:DEMO,auth,db});
  check(proof.archiveState===proof.projectionState,'CROSS_ROOT_PARTIAL_DESTINATION');
  if(proof.archiveState==='exact-prepared')return {status:'already-prepared',students:proof.students,documents:entries.length,writes:0,accessEnabled:false};
  check(proof.archiveState==='empty','UNEXPECTED_STATE');
  check(!failBeforeCommit,'INJECTED_PRECOMMIT_FAILURE');
  for(const [p,data] of entries)tx.create(firestore.doc(p),data);
  return {status:'prepared',students:proof.students,documents:entries.length,writes:entries.length,accessEnabled:false};
 });
}
