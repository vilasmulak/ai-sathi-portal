// Proposed read-only portal data adapter. No live config and no write methods.
// Caller must invalidate on every auth transition and clear displayed data.
import {createPortalAccess,firebaseServerReader} from './pat-pilot-access.mjs';
const parts=['students','first_students','subject_marks','headers','outcome_levels'];
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const good=(c,m)=>{if(!c)throw Error(m)};
const keys=(v,expected)=>v&&Object.keys(v).sort().join('|')===expected.split(' ').sort().join('|');
const integer=(x,a,b)=>Number.isInteger(x)&&x>=a&&x<=b;
const mark=m=>keys(m,'marks absent')&&typeof m.absent==='boolean'&&(m.marks===null||Array.isArray(m.marks)&&m.marks.every(v=>v===null||integer(v,0,100)));
const canonical=x=>Array.isArray(x)?'['+x.map(canonical).join(',')+']':x!==null&&typeof x==='object'?'{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+canonical(x[k])).join(',')+'}':JSON.stringify(x);
export async function projectionDigest(documents){const bytes=new TextEncoder().encode(canonical(documents));return [...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(x=>x.toString(16).padStart(2,'0')).join('')}
const text=x=>typeof x==='string'&&x.trim().length>0;
function assemble(root,rows){
 const students=[],byId=new Map(),roster=new Set();
 for(const r of rows.students){
  good(keys(r,'id grade division roll name gender marathi')&&uuid.test(r.id)&&integer(r.grade,2,8)&&['A','B','C','D'].includes(r.division)&&integer(r.roll,1,2147483647)&&text(r.name)&&[null,'Male','Female'].includes(r.gender)&&mark(r.marathi),'invalid student');
  const key=[r.grade,r.division,r.roll].join('/');good(!roster.has(key)&&!byId.has(r.id),'duplicate student');roster.add(key);
  const student={...r,subjects:{}};students.push(student);byId.set(r.id,student);
 }
 for(const r of rows.first_students){
  good(keys(r,'id grade division roll name')&&uuid.test(r.id)&&r.grade===1&&['A','B','C','D'].includes(r.division)&&integer(r.roll,1,2147483647)&&text(r.name),'invalid first student');
  const key=[1,r.division,r.roll].join('/');good(!roster.has(key)&&!byId.has(r.id),'duplicate first student');roster.add(key);byId.set(r.id,r);
 }
 for(const r of rows.subject_marks){
  good(keys(r,'studentId subject marks absent')&&['math','eng'].includes(r.subject)&&mark({marks:r.marks,absent:r.absent})&&Array.isArray(r.marks),'invalid subject mark');
  const s=byId.get(r.studentId);good(s&&s.grade>=2&&!Object.hasOwn(s.subjects,r.subject),'invalid subject relation');s.subjects[r.subject]={marks:r.marks,absent:r.absent};
 }
 for(const r of rows.headers)good(keys(r,'grade division details')&&integer(r.grade,2,8)&&['A','B','C','D'].includes(r.division)&&r.details&&Object.keys(r.details).every(k=>['centre','teacher','date'].includes(k)&&typeof r.details[k]==='string'),'invalid header');
 for(const r of rows.outcome_levels)good(keys(r,'studentId academicYear grade subject term levels updatedAt')&&byId.get(r.studentId)?.grade===r.grade&&typeof r.academicYear==='string'&&integer(r.term,1,2)&&r.levels&&typeof r.levels==='object','invalid outcome');
 students.sort((a,b)=>a.grade-b.grade||a.division.localeCompare(b.division)||a.roll-b.roll);
 return {school:{name:root.name,udise:root.udise},students,firstStudents:rows.first_students,headers:rows.headers,outcomeLevels:rows.outcome_levels};
}
export function createProjectionReader({auth,sdk,db,now=Date.now}){
 const read=firebaseServerReader(sdk,db),gate=createPortalAccess({auth,readFromServer:read,now});
 let serial=0;
 return {
  invalidate(){serial++;gate.invalidate()},
  async load(){
   const id=++serial,user=auth.currentUser;
   const current=()=>serial===id&&auth.currentUser===user&&user?.emailVerified===true;
   try{
    const access=await gate.check();
    if(!access.active||!current())return {kind:access.active?'session-changed':access.kind,data:null};
    const path=['patPortalSchools',access.schoolId];const root=await read(path);
    good(current()&&root?.schema==='pat-portal-projection-v1'&&root.state==='ready'&&root.schoolId===access.schoolId&&root.ownerUid===user.uid&&text(root.name)&&/^\d{11}$/.test(root.udise),'school not ready');
    good(keys(root.counts,parts.join(' '))&&parts.every(s=>integer(root.counts[s],0,399))&&parts.reduce((a,s)=>a+root.counts[s],0)<=399,'invalid counts');
    const rows={},documents={};
    for(const section of parts){
     good(current(),'session changed');
     const snap=await sdk.getDocsFromServer(sdk.query(sdk.collection(db,...path,section),sdk.limit(400)));
     good(current()&&snap.size===root.counts[section],'section count mismatch');
     rows[section]=snap.docs.map(d=>{const path=d.ref.path;good(typeof path==='string'&&path.startsWith('patPortalSchools/'+access.schoolId+'/'+section+'/')&&!Object.hasOwn(documents,path),'invalid path');const row=d.data();documents[path]=row;return row});
    }
    good(/^[a-f0-9]{64}$/.test(root.projectionDigest)&&await projectionDigest(documents)===root.projectionDigest,'projection fingerprint mismatch');
    const data=assemble(root,rows);
    const final=await gate.check();
    good(current()&&final.active&&final.schoolId===access.schoolId,'access changed');
    return {kind:final.kind,readOnly:true,expiresAt:final.expiresAt,data};
   }catch{return {kind:current()?'unavailable':'session-changed',data:null}}
  }
 };
}
