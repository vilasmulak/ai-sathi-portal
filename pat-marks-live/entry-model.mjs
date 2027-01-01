import {ASSESSMENT,SUBJECTS} from './pat-pilot-assessment.mjs';
import {assess,recordOf} from './pat-pilot-report.mjs';
export const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const assert=(condition,message)=>{if(!condition)throw Error(message)};
export function schema(grade,subject){const cfg=ASSESSMENT[subject]?.[grade];assert(cfg,'अवैध इयत्ता किंवा विषय');return cfg}
export function key(studentId,subject){assert(typeof studentId==='string'&&uuid.test(studentId.toLowerCase())&&Object.hasOwn(SUBJECTS,subject),'अवैध विद्यार्थी किंवा विषय');return studentId.toLowerCase()+'~'+subject}
export function normalize(grade,subject,marks,absent){
 const cfg=schema(grade,subject);assert(typeof absent==='boolean'&&Array.isArray(marks)&&marks.length===cfg.maxima.length,'गुणांची संख्या योग्य नाही');
 const values=marks.map((v,i)=>{assert(v===null||Number.isInteger(v)&&v>=0&&v<=cfg.maxima[i],'प्रश्न '+(i+1)+' चे गुण ० ते '+cfg.maxima[i]+' असावेत');assert(!absent||v===null,'अनुपस्थित विद्यार्थ्याचे गुण रिकामे ठेवा');return v});
 return {marks:values,absent};
}
export function fromInput(raw,max){const s=String(raw).trim();if(!s)return null;const v=Number(s.replace(/[०-९]/g,c=>String('०१२३४५६७८९'.indexOf(c))));assert(/^\d+$/.test(s.replace(/[०-९]/g,c=>String('०१२३४५६७८९'.indexOf(c))))&&Number.isInteger(v)&&v>=0&&v<=max,'गुण ० ते '+max+' असावेत');return v}
export function entriesFor(data,overlay,grade,division,subject){
 const cfg=schema(grade,subject);assert(['all','A','B','C','D'].includes(division),'अवैध तुकडी');return data.students.filter(s=>s.grade===grade&&(division==='all'||division===s.division)).sort((a,b)=>a.division.localeCompare(b.division)||a.roll-b.roll).map(s=>{
  const id=key(s.id,subject),r=overlay.get(id),a=assess(r||recordOf(s,subject),cfg);
  return {id,studentId:s.id.toLowerCase(),grade,subject,division:s.division,roll:s.roll,name:s.name,marks:[...a.marks],absent:a.kind==='absent',revision:r?.revision||0};
 });
}
export function mergeMarks(data,overlay){
 return {...data,students:data.students.map(s=>{const out={...s,subjects:{...s.subjects}};for(const subject of Object.keys(SUBJECTS)){const e=overlay.get(key(s.id,subject));if(!e)continue;const m=normalize(s.grade,subject,e.marks,e.absent);if(subject==='marathi')out.marathi=m;else out.subjects[subject]=m}return out})};
}
export function changed(a,b){return a.absent!==b.absent||a.marks.length!==b.marks.length||a.marks.some((v,i)=>v!==b.marks[i])}
