import {mountIntegrated} from './integrated-ui.mjs';
try{
 const root='https://www.gstatic.com/firebasejs/11.10.0/';
 const [appSDK,authSDK,storeSDK,{firebaseConfig}]=await Promise.all([import(root+'firebase-app.js'),import(root+'firebase-auth.js'),import(root+'firebase-firestore.js'),import('../cce-config.js')]);
 const app=appSDK.getApps().length?appSDK.getApp():appSDK.initializeApp(firebaseConfig);
 if(app.options.projectId!=='ai-sathi-portal')throw Error('Wrong project');
 const auth=authSDK.getAuth(app);
 // Use the default memory cache, never enable persistent Firestore storage.
 authSDK.onIdTokenChanged(auth,u=>{document.getElementById('login-access').hidden=!!u;});
 mountIntegrated({auth,sdk:{...authSDK,...storeSDK},db:storeSDK.getFirestore(app)});
}catch{
 document.getElementById('access-status').textContent='Firebase जोडणी उपलब्ध नाही; कोणताही डेटा उघडलेला नाही.';
}
