// Local demo only; accepts no data file, Firebase config, or project arguments.
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {restoreCreateOnly} from './store.mjs';
if(process.argv.length!==2||process.env.FIRESTORE_EMULATOR_HOST!=='127.0.0.1:8082')throw Error('Refusing anything except the fixed local restore emulator');
const projectId='demo-pat-restore';
const python=process.env.PAT_PYTHON||'python';
const synthetic=JSON.parse(execFileSync(python,['-B',fileURLToPath(new URL('plan.py',import.meta.url)),'--synthetic-emulator-plan'],{encoding:'utf8',maxBuffer:6000000}));
const {initializeApp,deleteApp}=await import('firebase-admin/app');
const {getFirestore}=await import('firebase-admin/firestore');
const app=initializeApp({projectId},'pat-restore-local-only');
try{
 const db=getFirestore(app);
 const first=await restoreCreateOnly(db,synthetic);
 const repeat=await restoreCreateOnly(db,synthetic);
 if(repeat.status!=='already_restored')throw Error('Repeat unexpectedly wrote documents');
 console.log(JSON.stringify({first,repeat,syntheticOnly:true,noProductionAccess:true}));
}finally{await deleteApp(app);}
