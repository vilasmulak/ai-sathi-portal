// Production-shaped READ-ONLY contract. No Firebase config, writes, payment
// instructions, cached reads or automatic link creation. Not wired to live site.
export const PAT_ANNUAL_FEE=50;
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const udise=/^[0-9]{11}$/;
const result=(kind,extra={})=>({kind,active:false,price:PAT_ANNUAL_FEE,...extra});
const validUser=u=>typeof u?.uid==='string'&&u.uid.length>0&&!u.uid.includes('/')&&u.emailVerified===true;
const ms=value=>{try{return typeof value?.toMillis==='function'?value.toMillis():NaN}catch{return NaN}};
export function checkPlan(plan,schoolId,now=Date.now()){
 if(!plan)return result('no-membership');
 if(plan.schoolId!==schoolId)return result('invalid-membership');
 if(plan.status==='pending'||plan.status==='declined'||plan.status==='revoked')return result(plan.status);
 if(plan.status!=='active')return result('invalid-membership');
 if(plan.kind==='lifetime'&&plan.amountINR===0)return result('lifetime',{active:true,price:0});
 const start=ms(plan.startsAt),end=ms(plan.expiresAt);
 if(plan.kind!=='annual'||plan.amountINR!==PAT_ANNUAL_FEE||!Number.isFinite(start)||!Number.isFinite(end)||end<=start)return result('invalid-membership');
 if(now<start)return result('not-started');
 if(now>=end)return result('expired');
 return result('annual',{active:true,expiresAt:end});
}
export function createPortalAccess({auth,readFromServer,now=Date.now}){
 let serial=0;
 return {
  invalidate(){serial++},
  async check(){
   const stamp=++serial,user=auth.currentUser;
   const current=()=>stamp===serial&&auth.currentUser===user&&validUser(user);
   if(!user)return result('login-required');
   if(!validUser(user))return result('verification-required');
   const read=async(...parts)=>{
    if(!current())throw Error('session-changed');
    const value=await readFromServer(parts);
    if(!current())throw Error('session-changed');
    return value;
   };
   try{
    const config=await read('patPortalConfig','current');
    if(config?.mode!=='read-only'||config.enabled!==true)return result('disabled');
    const link=await read('patPortalBindings',user.uid);
    if(!link)return result('not-linked');
    if(link.uid!==user.uid||link.state!=='verified'||typeof link.schoolId!=='string'||!uuid.test(link.schoolId)||typeof link.udise!=='string'||!udise.test(link.udise))return result('invalid-link');
    const school=await read('patPortalSchools',link.schoolId);
    if(!school||school.schoolId!==link.schoolId||school.ownerUid!==user.uid||school.udise!==link.udise||school.state!=='ready')return result('school-unavailable');
    const plan=await read('patPortalMemberships',link.schoolId);
    const gate=checkPlan(plan,link.schoolId,now());
    return gate.active?{...gate,schoolId:link.schoolId,readOnly:true}:gate;
   }catch{return result(current()?'unavailable':'session-changed')}
  }
 };
}
// Construct only in an approved authenticated deployment AFTER full rules audit.
// Server reads never fall back to cached documents. UI state is not authorization.
export function firebaseServerReader(sdk,db){
 return async path=>{
  const snap=await sdk.getDocFromServer(sdk.doc(db,...path));
  return snap.exists()?snap.data():null;
 };
}
