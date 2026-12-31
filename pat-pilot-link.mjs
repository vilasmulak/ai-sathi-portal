// Promote the private PAT route only after the existing server-side permit check.
import {createPortalAccess,firebaseServerReader} from './pat-pilot-access.mjs';
export function bindPilotLink({link,primary,card,auth,sdk,db,visible=()=>document.visibilityState==='visible',now=Date.now,setTimer=setTimeout,cancelTimer=clearTimeout}){
 const gate=createPortalAccess({auth,readFromServer:firebaseServerReader(sdk,db),now});
 const badge=card.querySelector('.badge'),price=card.querySelector('.price'),detail=card.querySelector('.detail');
 const original={href:primary.getAttribute('href'),mainText:primary.textContent,secondaryHref:link.getAttribute('href'),secondaryText:link.textContent,badgeText:badge.textContent,badgeClass:badge.className,priceHTML:price.innerHTML,detailText:detail.textContent};
 let seq=0,timer=null;
 const hideExtra=()=>{link.hidden=true;link.style.display='none';link.href=original.secondaryHref;link.textContent=original.secondaryText};
 function reset(){
  primary.href=original.href;primary.textContent=original.mainText;primary.removeAttribute('aria-disabled');
  badge.className=original.badgeClass;badge.textContent=original.badgeText;price.innerHTML=original.priceHTML;detail.textContent=original.detailText;hideExtra();
 }
 function clear(){seq++;gate.invalidate();cancelTimer(timer);timer=null;reset()}
 function waiting(){primary.removeAttribute('href');primary.setAttribute('aria-disabled','true');primary.textContent='PAT प्रवेश तपासत आहोत…'}
 function showOwner(){
  primary.href=original.secondaryHref;primary.textContent='PAT प्रणाली उघडा →';primary.removeAttribute('aria-disabled');
  badge.className='badge good';badge.textContent='खासगी चाचणी सक्रिय';price.textContent='आजीवन मोफत · ₹०';
  detail.textContent='आपल्या शाळेसाठी Firebase वाचन चाचणी सक्रिय आहे. गुणनोंद बदलता येणार नाही.';
  link.href=original.href;link.textContent='जुनी Hatchable प्रणाली';link.hidden=false;link.style.display='';
 }
 async function refresh(){
  clear();const id=seq,user=auth.currentUser;
  if(!visible()||user?.emailVerified!==true)return;
  waiting();const result=await gate.check();
  if(id!==seq||auth.currentUser!==user||!visible())return;
  if(!result.active||result.expiresAt<=now()){reset();return}
  showOwner();timer=setTimer(refresh,Math.max(0,Math.min(60000,result.expiresAt-now())));
 }
 clear();const unsub=sdk.onIdTokenChanged(auth,refresh,clear);
 return {refresh,clear,dispose(){clear();unsub?.()}};
}
if(typeof document!=='undefined'){
 const link=document.getElementById('pat-owner-pilot-link'),primary=document.getElementById('pat-main-action'),card=primary?.closest('[data-service="pat"]');
 if(link&&primary&&card){
  try{
   const root='https://www.gstatic.com/firebasejs/11.10.0/';
   const [a,b,c,{firebaseConfig}]=await Promise.all([import(root+'firebase-app.js'),import(root+'firebase-auth.js'),import(root+'firebase-firestore.js'),import('./cce-config.js')]);
   const app=a.getApps().length?a.getApp():a.initializeApp(firebaseConfig);
   if(app.options.projectId!=='ai-sathi-portal')throw Error('Wrong project');
   const control=bindPilotLink({link,primary,card,auth:b.getAuth(app),sdk:{...b,...c},db:c.getFirestore(app)});
   document.addEventListener('visibilitychange',()=>document.visibilityState==='visible'?control.refresh():control.clear());
   window.addEventListener('pagehide',control.clear);window.addEventListener('pageshow',e=>{if(e.persisted)control.refresh()});
  }catch{link.hidden=true;link.style.display='none'}
 }
}
