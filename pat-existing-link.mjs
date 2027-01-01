// Existing-member linking only. No student data, registration, payment, or Firestore writes.
export const PAT_ORIGIN='https://ai-satha-pat-smart.hatchable.site';
export const PORTAL_ORIGIN='https://aisathivilasmulak.in';
const verified=u=>!!u&&u.emailVerified===true&&typeof u.uid==='string'&&!!u.uid&&typeof u.email==='string'&&!!u.email;
export const memberLabel=(v)=>{
 if(!v||v.linked!==true)return 'जुने PAT खाते जोडलेले नाही.';
 if(v.membership?.lifetime===true&&v.membership?.active===true)return 'आजीवन सदस्यत्व सक्रिय.';
 if(v.membership?.active===true)return 'विद्यमान सदस्यत्व सक्रिय.';
 if(v.membership?.registered===true)return 'जुने सदस्यत्व सध्या सक्रिय नाही.';
 return 'या खात्याची शाळा नोंद उपलब्ध नाही.';
};
export function createLegacyLink({auth,fetcher=fetch,openWindow,randomNonce,now=Date.now,privatePopup=false,onState=()=>{}}){
 let generation=0,flow=null;
 function close(){generation++;if(flow?.popup&&!flow.popup.closed)flow.popup.close();flow=null}
 const current=(g,u)=>generation===g&&auth.currentUser===u&&verified(u);
 async function status(){
  const u=auth.currentUser,g=generation;
  if(!verified(u))return {kind:'verify'};
  if(privatePopup)return {kind:'ready',dataEnabled:false};
  try{
   const token=await u.getIdToken(true);
   if(!current(g,u))return {kind:'changed'};
   const r=await fetcher(PAT_ORIGIN+'/api/portal-status',{method:'POST',credentials:'omit',cache:'no-store',headers:{Authorization:'Bearer '+token}});
   if(!current(g,u))return {kind:'changed'};
   if(!r.ok)return {kind:'unavailable'};
   const v=await r.json();
   if(!current(g,u)||typeof v.linked!=='boolean'||v.enrollmentOpen!==false)return {kind:'unavailable'};
   return {kind:v.linked?'linked':'unlinked',label:memberLabel(v),dataEnabled:false};
  }catch{return {kind:'unavailable'}}
 }
 function start(){
  close();
  const u=auth.currentUser;if(!verified(u))return false;
  const g=generation,nonce=randomNonce();
  if(!/^[0-9a-f]{32}$/.test(nonce))return false;
  const popup=openWindow(PAT_ORIGIN+'/portal-link.html#'+nonce);
  if(!popup)return false;
  flow={popup,nonce,u,g,deadline:now()+300000,tokenSent:false};return true;
 }
 async function message(e){
  const f=flow;
  if(!f||!current(f.g,f.u)||now()>=f.deadline||e.origin!==PAT_ORIGIN||e.source!==f.popup||e.data?.nonce!==f.nonce)return false;
  if(e.data.type==='AI_SATHI_PAT_LINK_READY'&&!f.tokenSent){
   f.tokenSent=true;
   try{
    const token=await f.u.getIdToken(true);
    if(flow!==f||!current(f.g,f.u)||now()>=f.deadline||f.popup.closed)return false;
    f.popup.postMessage({type:'AI_SATHI_PAT_LINK_TOKEN',nonce:f.nonce,token},PAT_ORIGIN);
    return true;
   }catch{close();onState({kind:'unavailable'});return false}
  }
  if(e.data.type==='AI_SATHI_PAT_LINK_DONE'&&f.tokenSent){
   close();const v=privatePopup?{kind:'pendingConfirmation',dataEnabled:false}:await status();onState(v);return true;
  }
  if(['AI_SATHI_PAT_LINK_CANCEL','AI_SATHI_PAT_LINK_FAILED'].includes(e.data.type)){
   close();onState({kind:'unavailable'});return true;
  }
  return false;
 }
 return {start,status,message,close};
}
