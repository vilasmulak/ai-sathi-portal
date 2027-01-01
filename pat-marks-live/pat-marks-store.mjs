// Candidate only: never mount on production until its independent write permit and candidate rules are approved.
import {createPortalAccess,firebaseServerReader} from './pat-pilot-access.mjs';
import {key,normalize,uuid} from './entry-model.mjs';
export const CHUNK=8;
const term=1,academicYear='2026-27';
const require=(v,msg)=>{if(!v)throw Error(msg)};
export function createMarksStore({auth,sdk,db,now=Date.now}){
 const reader=firebaseServerReader(sdk,db),gate=createPortalAccess({auth,readFromServer:reader,now});
 let epoch=0;
 async function allowed(write=false){
  const stamp=epoch,user=auth.currentUser;
  const a=await gate.check();require(a.active&&stamp===epoch&&auth.currentUser===user,'प्रवेश बंद');
  let writeExpiresAt=0;
  if(write){
   const p=await reader(['patPortalWritePilot','current']),start=p?.startsAt?.toMillis(),end=p?.expiresAt?.toMillis();
   require(stamp===epoch&&auth.currentUser===user&&p?.enabled===true&&p.mode==='owner-marks-only'&&p.uid===user.uid&&p.schoolId===a.schoolId&&Number.isFinite(start)&&Number.isFinite(end)&&start<=now()&&now()<end&&end<=a.expiresAt&&end-start<=86400000,'गुणनोंदची परवानगी बंद');
   writeExpiresAt=end;
  }
  return {...a,user,stamp,writeExpiresAt};
 }
 const current=a=>a.stamp===epoch&&auth.currentUser===a.user&&auth.currentUser?.emailVerified===true;
 return {
  invalidate(){epoch++;gate.invalidate()},
  async writeWindow(){try {const a=await allowed(true);return {active:true,expiresAt:a.writeExpiresAt}}catch{return {active:false,expiresAt:0}}},
  async load(data){
   const a=await allowed(),byId=new Map(data.students.map(s=>[s.id.toLowerCase(),s]));
   const snap=await sdk.getDocsFromServer(sdk.query(sdk.collection(db,'patPortalSchools',a.schoolId,'marks_entries'),sdk.limit(400)));
   require(current(a)&&snap.size<400,'नोंदींची पडताळणी अयशस्वी');
   const map=new Map();
   for(const d of snap.docs){const v=d.data(),s=byId.get(v.studentId);require(s&&s.grade===v.grade&&uuid.test(v.studentId)&&key(v.studentId,v.subject)===d.id&&v.academicYear===academicYear&&v.term===term&&Number.isInteger(v.revision)&&v.revision>0&&v.updatedBy===a.user.uid,'अवैध नोंद');const m=normalize(v.grade,v.subject,v.marks,v.absent);map.set(d.id,{...v,...m})}
   return map;
  },
  async save(rows,{onProgress=()=>{}}={}){
   require(Array.isArray(rows)&&rows.length>0&&rows.length<=399,'नोंदींची संख्या अवैध');
   const ids=new Set(),clean=rows.map(r=>{const id=key(r.studentId,r.subject);require(id===r.id&&!ids.has(id)&&Number.isInteger(r.revision)&&r.revision>=0&&r.revision<2147483647,'अवैध पुनरावृत्ती');ids.add(id);return {id,studentId:r.studentId,grade:r.grade,subject:r.subject,academicYear,term,revision:r.revision+1,...normalize(r.grade,r.subject,r.marks,r.absent)}});
   let saved=0;
   for(let i=0;i<clean.length;i+=CHUNK){
    let a;
    try{
     a=await allowed(true);const group=clean.slice(i,i+CHUNK),batch=sdk.writeBatch(db);
     for(const r of group){const {id,...fields}=r;batch.set(sdk.doc(db,'patPortalSchools',a.schoolId,'marks_entries',id),{...fields,updatedBy:a.user.uid,updatedAt:sdk.serverTimestamp()})}
     require(current(a),'सत्र बदलले');await batch.commit();saved+=group.length;onProgress(saved,clean.length);
    }catch(e){return {status:'stopped',saved,total:clean.length,reloadRequired:true}};
   }
   return {status:'saved',saved,total:clean.length,reloadRequired:true};
  }
 };
}
