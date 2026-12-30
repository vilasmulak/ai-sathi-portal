import {ASSESSMENT,SUBJECTS} from './pat-pilot-assessment.mjs';
const sum=a=>a.reduce((n,v)=>n+v,0);
const completeSum=a=>a.every(v=>v!==null)?sum(a):null;
export const recordOf=(s,subject)=>subject==='marathi'?s.marathi:s.subjects?.[subject];
export function assess(record,cfg){
 if(record?.absent===true)return {kind:'absent',marks:cfg.maxima.map(()=>null),oral:null,written:null,total:null};
 const marks=record?.marks;
 if(!Array.isArray(marks)||marks.length!==cfg.maxima.length||marks.some((v,i)=>v!==null&&(!Number.isInteger(v)||v<0||v>cfg.maxima[i])))return {kind:'missing',marks:cfg.maxima.map(()=>null),oral:null,written:null,total:null};
 return {kind:marks.every(v=>v!==null)?'complete':marks.every(v=>v===null)?'missing':'partial',marks,oral:completeSum(marks.slice(0,cfg.oralCount)),written:completeSum(marks.slice(cfg.oralCount)),total:completeSum(marks)};
}
export const states={absent:'अनुपस्थित',complete:'पूर्ण',missing:'बाकी',partial:'अपूर्ण'};
export function metrics(data){
 const grades=[],total={students:0,complete:0,absent:0,pending:0};
 for(let grade=2;grade<=8;grade++){
  const rows=data.students.filter(s=>s.grade===grade),r={grade,students:rows.length,complete:0,absent:0,pending:0};
  for(const s of rows)for(const subject of Object.keys(SUBJECTS)){const {kind}=assess(recordOf(s,subject),ASSESSMENT[subject][grade]);r[kind==='complete'?'complete':kind==='absent'?'absent':'pending']++}
  for(const k of Object.keys(total))total[k]+=r[k];grades.push(r);
 }return {total,grades};
}
export function buildReport(data,{grade,division,subject,mode='marks',threshold=50}){
 const cfg=ASSESSMENT[subject]?.[grade];if(!cfg||!['all','A','B','C','D'].includes(division))throw Error('Invalid filter');
 const students=data.students.filter(s=>s.grade===grade&&(division==='all'||s.division===division)).sort((a,b)=>a.division.localeCompare(b.division)||a.roll-b.roll);
 const results=students.map(s=>({s,a:assess(recordOf(s,subject),cfg)}));
 const oral=sum(cfg.maxima.slice(0,cfg.oralCount)),written=sum(cfg.maxima.slice(cfg.oralCount));
 const hdr=division==='all'?null:data.headers.find(h=>h.grade===grade&&h.division===division)?.details;
 const titles=['संकलित मूल्यमापन १ · २०२६–२७',data.school.name,'इयत्ता '+grade+' | तुकडी '+(division==='all'?'सर्व':division)+' | '+SUBJECTS[subject]];
 if(hdr)titles.push('केंद्र: '+(hdr.centre||'—')+' | वर्गशिक्षक: '+(hdr.teacher||'—')+' | दिनांक: '+(hdr.date||'—'));
 if(mode==='analysis'){
  if(!Number.isFinite(threshold)||threshold<1||threshold>100)throw Error('Invalid threshold');
  const eligible=results.filter(r=>r.a.kind==='complete');
  const headers=['प्रश्न','अध्ययन निष्पत्ती संकेतांक','कमाल गुण','पूर्ण नोंदी','सरासरी %','सराव आवश्यक','विद्यार्थी'];
  const rows=cfg.maxima.map((max,i)=>{
   const low=eligible.filter(({a})=>a.marks[i]*100/max<threshold);
   const average=eligible.length?Math.round(eligible.reduce((n,{a})=>n+a.marks[i],0)*1000/(max*eligible.length))/10:null;
   return [i+1,cfg.codes[i],max,eligible.length,average,low.length,low.map(({s})=>s.division+'-'+s.roll+' '+s.name).join(', ')];
  });
  return {titles:[...titles,'अध्ययन निष्पत्तीनिहाय विश्लेषण | सराव मर्यादा '+threshold+'% (अधिकृत उत्तीर्ण निकष नाही)'],headers,rows,widths:[10,26,12,12,15,16,52],rotateFrom:100,rotateTo:100,freezeColumns:2,filename:'PAT-analysis-'+grade+'-'+division+'-'+subject,students:students.length,complete:eligible.length};
 }
 const headers=['तुकडी','अ. क्र.','विद्यार्थ्याचे नाव','लिंग',...cfg.codes.map((code,i)=>'प्र. '+(i+1)+' · '+code+' / '+cfg.maxima[i]),'तोंडी / '+oral,'लेखी / '+written,'एकूण / '+(oral+written),'स्थिती'];
 const rows=results.map(({s,a})=>[s.division,s.roll,s.name,s.gender==='Male'?'Male':s.gender==='Female'?'Female':'',...a.marks,a.oral,a.written,a.total,states[a.kind]]);
 return {titles:[...titles,'अध्ययन निष्पत्तीनिहाय व प्रश्ननिहाय गुणनोंद तक्ता'],headers,rows,widths:[8,8,33,12,...cfg.maxima.map(()=>9),12,12,12,12],rotateFrom:4,rotateTo:4+cfg.maxima.length,freezeColumns:4,filename:'PAT-marks-'+grade+'-'+division+'-'+subject,students:students.length};
}
