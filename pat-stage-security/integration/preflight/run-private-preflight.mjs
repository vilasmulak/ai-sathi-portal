// Run ONLY in an authorized private admin workspace. No production write path.
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {initializeApp,applicationDefault,deleteApp} from 'firebase-admin/app';
import {getAuth} from 'firebase-admin/auth';
import {getFirestore} from 'firebase-admin/firestore';
import {preflight,validateIntent} from './preflight-core.mjs';
const args=process.argv.slice(2),expectedProjectId='ai-sathi-portal';
let app;
try{
 if(args.length!==5||args[0]!=='--intent'||args[2]!=='--snapshot'||!['--offline','--authorized-read-only'].includes(args[4]))throw Error('INVALID_ARGUMENTS');
 if(process.env.FIRESTORE_EMULATOR_HOST||process.env.FIREBASE_AUTH_EMULATOR_HOST)throw Error('DEMO_ENVIRONMENT_NOT_ALLOWED');
 const intent=JSON.parse(readFileSync(args[1],'utf8'));validateIntent(intent,expectedProjectId);
 const input=spawnSync(process.env.PAT_PYTHON||'python3',['-B',fileURLToPath(new URL('./prepare_input.py',import.meta.url)),'--intent',args[1],'--snapshot',args[3]],{encoding:'utf8',maxBuffer:32*1024*1024});
 if(input.status!==0)throw Error('SOURCE_REVIEW_FAILED');
 const plans=JSON.parse(input.stdout);
 if(args[4]==='--offline'){
  console.log(JSON.stringify({status:'offline-input-verified',students:intent.expectedCount,archiveDocuments:Object.keys(plans.archive.documents).length,projectionDocuments:Object.keys(plans.projection.documents).length,identityVerified:false,productionWrites:0,cloudReads:0},null,2));
 }else{
  // No credential or token is accepted as a CLI argument. Admin credentials
  // must be local and authorized by the project owner; never share them.
  app=initializeApp({projectId:expectedProjectId,credential:applicationDefault()},'pat-private-readonly');
  const f=getFirestore(app),auth=getAuth(app);
  const db={get:async p=>{const s=await f.doc(p).get();return s.exists?s.data():null},list:async(p,max)=>{const s=await f.collection(p).limit(max).get();return s.docs.map(d=>({path:d.ref.path,data:d.data()}))}};
  console.log(JSON.stringify(await preflight({intent,plans,expectedProjectId,auth,db}),null,2));
 }
}catch(e){
 const code=typeof e?.message==='string'&&/^[A-Z_]{3,80}$/.test(e.message)?e.message:'PREFLIGHT_FAILED_OR_AUTHORIZATION_MISSING';
 console.error(code+'; details withheld; no writes performed');process.exitCode=1;
}finally{if(app)await deleteApp(app)}
