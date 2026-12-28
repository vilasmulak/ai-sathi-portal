// Actual emulator adapter. All network targets are fixed loopback; no live credentials.
import {initializeApp} from 'firebase/app';
import {initializeAuth,browserSessionPersistence,connectAuthEmulator,onAuthStateChanged,signInWithEmailAndPassword,signOut} from 'firebase/auth';
import * as fs from 'firebase/firestore';
import {createStageAdapter} from '../membership.mjs';
import {accounts,fixtureFor,assertLocal,password,projectId} from './fixtures.mjs';
export function createLocalBackend(loc=location){
 assertLocal(loc);
 const app=initializeApp({projectId,apiKey:'demo-local-only-api-key',authDomain:'demo-pat-stage.firebaseapp.com',appId:'1:000000000000:web:localdemo'},'pat-local-only');
 const auth=initializeAuth(app,{persistence:browserSessionPersistence});
 connectAuthEmulator(auth,'http://127.0.0.1:9099',{disableWarnings:false});
 const db=fs.getFirestore(app);
 fs.connectFirestoreEmulator(db,'127.0.0.1',8080);
 const adapter=createStageAdapter(fs,db),ref=(c,k)=>fs.doc(db,c,k);
 function requireUser(user){
  const f=fixtureFor(user);
  if(!f||auth.currentUser?.uid!==user.uid||user.emailVerified!==true)throw Error('Verified synthetic user required');
  return f;
 }
 async function read(c,k){const s=await fs.getDocFromServer(ref(c,k));return s.exists()?s.data():null;}
 return {
  observe:fn=>onAuthStateChanged(auth,fn),
  async login(key){if(!Object.hasOwn(accounts,key))throw Error('Unknown fixture');await signInWithEmailAndPassword(auth,accounts[key].email,password);},
  logout:()=>signOut(auth),
  async snapshot(user){
   requireUser(user);
   const stage=await read('patStageConfig','current');
   if(stage?.enabled!==true||stage?.syntheticOnly!==true)throw Error('Disabled');
   const role=await read('patStageAdmins',user.uid);
   if(role?.email===user.email){
    const q=fs.query(fs.collection(db,'patStagePaymentRequests'),fs.where('status','==','pending'),fs.limit(100));
    const requests=await fs.getDocsFromServer(q);
    return {admin:true,requests:requests.docs.map(s=>s.data())};
   }
   const [enrollment,membership,payment]=await Promise.all([read('patStageEnrollments',user.uid),read('patStageMemberships',user.uid),read('patStagePaymentRequests',user.uid)]);
   return {admin:false,enrollment,membership,payment};
  },
  register(user){const f=requireUser(user);if(!f.udise)throw Error('No school fixture');return adapter.register(user,{schoolName:f.schoolName,udise:f.udise});},
  request(user,utr){requireUser(user);return adapter.request(user,utr);},
  async review(user,uid,approve,verified){requireUser(user);return adapter.review(user,uid,approve,verified);}
 };
}
