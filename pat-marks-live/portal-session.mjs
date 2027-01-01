// Private staging only. Caller must deliberately bind an existing authenticated session.
// This controller never creates accounts, enables permits, updates rules, or writes original projections.
import {createPortalAccess,firebaseServerReader} from './pat-pilot-access.mjs';
import {createProjectionReader} from './pat-pilot-reader.mjs';
import {createMarksStore} from './pat-marks-store.mjs';
import {mergeMarks,key,normalize,changed} from './entry-model.mjs';
const sameRow=(a,b)=>!!a&&!!b&&a.revision===b.revision&&a.grade===b.grade&&a.subject===b.subject&&a.studentId===b.studentId&&!changed(a,b);
const sameMap=(a,b)=>a.size===b.size&&[...a].every(([id,r])=>sameRow(r,b.get(id)));
export function createIntegratedSession({auth,sdk,db,now=Date.now}){
 const gate=createPortalAccess({auth,readFromServer:firebaseServerReader(sdk,db),now});
 const reader=createProjectionReader({auth,sdk,db,now}),marks=createMarksStore({auth,sdk,db,now});
 let epoch=0,base=null,overlay=null,owner=null,schoolId=null,expiresAt=0,writeExpiresAt=0,busy=false;
 const current=(stamp,u)=>epoch===stamp&&u===owner&&u===auth.currentUser&&u?.emailVerified===true;
 const clear=()=>{epoch++;base=null;overlay=null;owner=null;schoolId=null;expiresAt=0;writeExpiresAt=0;busy=false;reader.invalidate();marks.invalidate();gate.invalidate()};
 const status=()=>({active:!!base&&auth.currentUser===owner&&owner?.emailVerified===true&&now()<expiresAt,write:!!base&&auth.currentUser===owner&&owner?.emailVerified===true&&now()<expiresAt&&now()<writeExpiresAt,busy,expiresAt,writeExpiresAt});
 const getData=()=>{if(!status().active)throw Error('प्रवेश बंद');return mergeMarks(base,overlay)};
 const verify=async(stamp,u)=>{const a=await gate.check();if(!current(stamp,u)||!a.active||a.schoolId!==schoolId)throw Error('प्रवेश बंद');expiresAt=a.expiresAt;return a};
 const refreshWindow=async(stamp,u)=>{const w=await marks.writeWindow();if(!current(stamp,u))throw Error('सत्र बदलले');writeExpiresAt=w.active?w.expiresAt:0;return w.active};
 const fail=(stamp,result)=>{if(epoch===stamp)clear();return result};
 return {
  clear,status,getData,
  async load(){
   clear();const stamp=epoch,u=auth.currentUser;owner=u;busy=true;
   try{
    const a=await gate.check();if(!current(stamp,u)||!a.active)return fail(stamp,{kind:a.kind,active:false});schoolId=a.schoolId;
    const r=await reader.load();if(!current(stamp,u)||!r.data)return fail(stamp,{kind:r.kind,active:false});
    const o=await marks.load(r.data);
    await verify(stamp,u);await refreshWindow(stamp,u);
    if(!current(stamp,u))throw Error('सत्र बदलले');
    base=r.data;overlay=o;busy=false;
    return {kind:'ready',...status(),students:base.students.length,base,overlay:new Map(overlay)};
   }catch{return fail(stamp,{kind:'unavailable',active:false})}
  },
  // Never export stale data or data obtained before the latest permission check.
  // Re-read immutable projection (fingerprint checked by reader) and authoritative overlay;
  // if another session saved a revision, refresh explicitly rather than quietly exporting a stale snapshot.
  async authorizeReport(){
   if(!status().active||busy)return {ok:false,reason:'closed'};
   const stamp=epoch,u=owner;busy=true;
   try{
    await verify(stamp,u);
    const r=await reader.load();if(!r.data||!current(stamp,u))throw Error('मूळ नोंद पडताळणी अयशस्वी');
    const server=await marks.load(r.data);
    await verify(stamp,u);
    if(!current(stamp,u))throw Error('सत्र बदलले');
    const stale=!sameMap(overlay,server)||JSON.stringify(base)!==JSON.stringify(r.data);
    if(stale)return fail(stamp,{ok:false,reason:'stale'});
    busy=false;return {ok:true};
   }catch{return fail(stamp,{ok:false,reason:'closed'})}
  },
  async recheck(){
   if(!status().active||busy)return {active:false,busy};
   const stamp=epoch,u=owner;busy=true;
   try{await verify(stamp,u);await refreshWindow(stamp,u);if(!current(stamp,u))throw Error('सत्र बदलले');busy=false;return status()}catch{return fail(stamp,{active:false})}
  },
  async save(rows,{onProgress=()=>{}}={}){
   if(!status().write||busy)return {status:'stopped',saved:0,reason:'write-closed'};
   const stamp=epoch,u=owner;busy=true;
   try{
    await verify(stamp,u);
    if(!await refreshWindow(stamp,u)){busy=false;return {status:'stopped',saved:0,reason:'write-closed'}}
    if(!Array.isArray(rows)||!rows.length||rows.length>399)throw Error('अवैध नोंद');
    const roster=new Map(base.students.map(s=>[s.id.toLowerCase(),s])),seen=new Set(),expected=new Map();
    // Reject edits to an unrelated pupil/grade, duplicate rows or stale revisions before any write.
    for(const r of rows){
     const id=key(r.studentId,r.subject),student=roster.get(r.studentId),prior=overlay.get(id);
     if(!student||student.grade!==r.grade||r.id!==id||seen.has(id)||(prior?.revision||0)!==r.revision)throw Error('अवैध / जुनी नोंद');
     seen.add(id);expected.set(id,{...normalize(r.grade,r.subject,r.marks,r.absent),studentId:r.studentId,grade:r.grade,subject:r.subject,revision:r.revision+1});
    }
    const result=await marks.save(rows,{onProgress:(n,total)=>{if(current(stamp,u))onProgress(n,total)}});
    if(!current(stamp,u))return {status:'stopped',saved:result.saved,reason:'session-changed'};
    // Even on acknowledged commit, a separate server read proves the written values and revisions.
    const freshlyRead=await marks.load(base);
    await verify(stamp,u);
    if(!current(stamp,u))throw Error('सत्र बदलले');
    const count=[...expected].filter(([id,r])=>sameRow(r,freshlyRead.get(id))).length;
    if(result.status!=='saved'||count!==rows.length)return fail(stamp,{status:'stopped',saved:count,reason:'readback-mismatch'});
    overlay=freshlyRead;await refreshWindow(stamp,u);if(!current(stamp,u))throw Error('सत्र बदलले');
    busy=false;return {status:'saved',saved:count,overlay:new Map(overlay),write:status().write};
   }catch{return fail(stamp,{status:'stopped',saved:0,reason:'verification-failed'})}
  }
 };
}
