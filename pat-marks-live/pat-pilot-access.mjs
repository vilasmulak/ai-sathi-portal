// No write methods, no embedded account identifiers. Firebase server reads only.
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const valid=u=>typeof u?.uid==='string'&&u.uid.length>0&&!u.uid.includes('/')&&u.emailVerified===true;
const time=x=>typeof x?.toMillis==='function'?x.toMillis():NaN;
export function createPortalAccess({auth,readFromServer,now=Date.now}){
 let serial=0;
 const denied=kind=>({kind,active:false});
 return {invalidate(){serial++},async check(){
  const stamp=++serial,u=auth.currentUser;
  if(!u)return denied('login-required');
  if(!valid(u))return denied('verification-required');
  const current=()=>stamp===serial&&auth.currentUser===u&&valid(u);
  const read=async(...path)=>{if(!current())throw Error('session-changed');const d=await readFromServer(path);if(!current())throw Error('session-changed');return d};
  try{
   const pub=await read('patPortalConfig','current');
   if(pub!==null&&pub.enabled!==false)return denied('public-not-closed');
   const p=await read('patPortalPilot','current');
   if(!p||p.enabled!==true||p.mode!=='owner-read-only'||p.uid!==u.uid||!uuid.test(p.schoolId))return denied('pilot-closed');
   const start=time(p.startsAt),expires=time(p.expiresAt),t=now();
   if(!Number.isFinite(start)||!Number.isFinite(expires)||expires<=start||expires-start>86400000||t<start||t>=expires)return denied('pilot-closed');
   const b=await read('patPortalBindings',u.uid);
   if(!b||b.uid!==u.uid||b.schoolId!==p.schoolId||b.state!=='verified'||!/^\d{11}$/.test(b.udise))return denied('not-linked');
   const s=await read('patPortalSchools',p.schoolId);
   if(!s||s.ownerUid!==u.uid||s.schoolId!==p.schoolId||s.udise!==b.udise||s.state!=='ready')return denied('not-linked');
   const m=await read('patPortalMemberships',p.schoolId);
   if(m?.schoolId!==p.schoolId||m.status!=='active'||m.kind!=='lifetime'||m.amountINR!==0)return denied('not-lifetime');
   return {kind:'lifetime',active:true,readOnly:true,schoolId:p.schoolId,expiresAt:expires};
  }catch{return denied(current()?'pilot-closed-or-unavailable':'session-changed')}
 }};
}
export const firebaseServerReader=(sdk,db)=>async path=>{const s=await sdk.getDocFromServer(sdk.doc(db,...path));return s.exists()?s.data():null};
