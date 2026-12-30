// Keep the education hub untouched. Hide the extra route unless the server authorizes the pilot.
import {createPortalAccess,firebaseServerReader} from './pat-pilot-access.mjs';
export function bindPilotLink({link,auth,sdk,db,visible=()=>document.visibilityState==='visible'}){
 const gate=createPortalAccess({auth,readFromServer:firebaseServerReader(sdk,db)});
 let seq=0,timer=null;
 const clear=()=>{seq++;gate.invalidate();clearTimeout(timer);link.hidden=true;link.style.display='none'};
 async function refresh(){
  clear();const id=seq;const user=auth.currentUser;
  if(!visible()||user?.emailVerified!==true)return;
  const result=await gate.check();
  if(id!==seq||auth.currentUser!==user||!visible()||!result.active)return;
  link.style.display='';link.hidden=false;
  // Only authorized accounts poll, and the link disappears immediately at expiry.
  timer=setTimeout(refresh,Math.max(0,Math.min(60000,result.expiresAt-Date.now())));
 }
 clear();
 const unsub=sdk.onIdTokenChanged(auth,refresh,clear);
 return {refresh,clear,dispose(){clear();unsub?.()}};
}
if(typeof document!=='undefined'){
 const link=document.getElementById('pat-owner-pilot-link');
 if(link){
  try{
   const root='https://www.gstatic.com/firebasejs/11.10.0/';
   const [a,b,c,{firebaseConfig}]=await Promise.all([import(root+'firebase-app.js'),import(root+'firebase-auth.js'),import(root+'firebase-firestore.js'),import('./cce-config.js')]);
   const app=a.getApps().length?a.getApp():a.initializeApp(firebaseConfig);
   if(app.options.projectId!=='ai-sathi-portal')throw Error('Wrong project');
   const control=bindPilotLink({link,auth:b.getAuth(app),sdk:{...b,...c},db:c.getFirestore(app)});
   document.addEventListener('visibilitychange',()=>document.visibilityState==='visible'?control.refresh():control.clear());
   window.addEventListener('pagehide',control.clear);window.addEventListener('pageshow',e=>{if(e.persisted)control.refresh()});
  }catch{link.hidden=true;link.style.display='none'}
 }
}
