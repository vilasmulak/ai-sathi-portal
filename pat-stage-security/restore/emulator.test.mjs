import {before,after,test} from 'node:test';
import {readFileSync} from 'node:fs';
import {initializeTestEnvironment,assertFails} from '@firebase/rules-unit-testing';
import {doc,getDoc,setDoc,collection,getDocs,deleteDoc} from 'firebase/firestore';
let env;
const root='patRestoreRehearsals/00000000-0000-0000-0000-000000000001';
before(async()=>{if(process.env.FIRESTORE_EMULATOR_HOST!=='127.0.0.1:8082')throw Error('Local demo only');env=await initializeTestEnvironment({projectId:'demo-pat-restore',firestore:{rules:readFileSync(new URL('restore.rules',import.meta.url),'utf8')}});});
after(async()=>{await env?.cleanup();});
test('restore archive cannot be read or changed by any browser user',async()=>{
 for(const db of [env.unauthenticatedContext().firestore(),env.authenticatedContext('synthetic-user',{email:'school@example.invalid',email_verified:true}).firestore(),env.authenticatedContext('synthetic-admin',{admin:true}).firestore()]){
  await assertFails(getDoc(doc(db,root)));
  await assertFails(getDocs(collection(db,root,'students')));
  await assertFails(setDoc(doc(db,root),{accessEnabled:true}));
  await assertFails(deleteDoc(doc(db,root)));
 }
});
