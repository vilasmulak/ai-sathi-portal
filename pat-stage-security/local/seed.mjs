// Run only inside local emulators: fixed demo project, never cloud services.
import {initializeApp,deleteApp} from 'firebase-admin/app';
import {getAuth} from 'firebase-admin/auth';
import {getFirestore,FieldValue} from 'firebase-admin/firestore';
import {accounts,password,projectId} from './fixtures.mjs';
if(process.env.FIREBASE_AUTH_EMULATOR_HOST!=='127.0.0.1:9099'||process.env.FIRESTORE_EMULATOR_HOST!=='127.0.0.1:8080')throw Error('Refusing seed outside fixed loopback emulators');
const app=initializeApp({projectId},'pat-demo-seed');
try{
 const auth=getAuth(app),db=getFirestore(app);
 for(const a of Object.values(accounts)){
  const patch={email:a.email,emailVerified:a.emailVerified,password,displayName:a.label,disabled:false};
  try{await auth.getUser(a.uid);await auth.updateUser(a.uid,patch);}
  catch(e){if(e.code!=='auth/user-not-found')throw e;await auth.createUser({uid:a.uid,...patch});}
 }
 const life=accounts.lifetime;
 const batch=db.batch();
 batch.set(db.doc('patStageConfig/current'),{enabled:true,syntheticOnly:true});
 batch.set(db.doc('patStageAdmins/'+accounts.reviewer.uid),{email:accounts.reviewer.email});
 batch.set(db.doc('patStageEnrollments/'+life.uid),{uid:life.uid,email:life.email,schoolName:life.schoolName,udise:life.udise,synthetic:true,createdAt:FieldValue.serverTimestamp()});
 batch.set(db.doc('patStageMemberships/'+life.uid),{uid:life.uid,udise:life.udise,kind:'lifetime'});
 batch.set(db.doc('patStageSchoolClaims/'+life.udise),{uid:life.uid,verifiedAt:FieldValue.serverTimestamp(),verifiedBy:accounts.reviewer.uid});
 await batch.commit();
 console.log('Synthetic emulator accounts seeded. No cloud connection.');
}finally{await deleteApp(app);}
