import {ASSESSMENT,SUBJECTS} from './pat-pilot-assessment.mjs';
import {assess,recordOf,states} from './pat-pilot-report.mjs';
export const REPORT_TYPES={marks:'प्रश्ननिहाय गुणनोंद तक्ता',combined:'एकत्रित गुणपत्रक',individual:'विद्यार्थीनिहाय प्रगतीपत्रक',analysis:'अध्ययन निष्पत्तीनिहाय विश्लेषण',remedial:'उपचारात्मक अध्यापन कृती आराखडा',summary:'शाळेचा एकत्रित निकाल'};
const totalOf=a=>a.reduce((s,x)=>s+x,0);
const avgPct=(val,max)=>max&&val!==null?Math.round(10000*val/max)/100:null;
const numGrade=g=>Number(g);
function selected(data,g,d){return data.students.filter(s=>s.grade===g&&(d==='all'||s.division===d)).sort((a,b)=>a.division.localeCompare(b.division)||a.roll-b.roll||a.name.localeCompare(b.name))}
function detail(data,g,d){return d==='all'?{}:data.headers?.find(h=>h.grade===g&&h.division===d)?.details||{}}
function makeHead(data,g,d,title,subject){const h=detail(data,g,d),school=data.school||{};return [
 'संकलित चाचणी क्र. १ : सन २०२६–२७',
 title,
 (school.name||'शाळेचे नाव उपलब्ध नाही')+'  |  UDISE : '+(school.udise||'—'),
 (g?'इयत्ता : '+g+'  |  तुकडी : '+(d==='all'?'सर्व':d):'इयत्ता : २ री ते ८ वी')+(subject?'  |  विषय : '+SUBJECTS[subject]:''),
 'केंद्र : '+(h.centre||school.centre||'—')+'  |  वर्गशिक्षक : '+(h.teacher||'—')+'  |  दिनांक : '+(h.date||'—'),
 ...(h.mobile?['मोबाईल : '+h.mobile]:[])
];}
const evaluate=(r,s)=>assess(recordOf(r,s),ASSESSMENT[s][r.grade]);
function scorePair(v,m){return v===null?'—':v+' / '+m}
function rowTotals(r){const subs=Object.keys(SUBJECTS).map(s=>{const c=ASSESSMENT[s][r.grade],a=evaluate(r,s);return {s,c,a,max:totalOf(c.maxima),om:totalOf(c.maxima.slice(0,c.oralCount)),wm:totalOf(c.maxima.slice(c.oralCount))}});const max=totalOf(subs.map(x=>x.max));const complete=subs.every(x=>x.a.kind==='complete');const earned=complete?totalOf(subs.map(x=>x.a.total)):null;return {subs,max,earned,pct:avgPct(earned,max),kind:complete?'पूर्ण':subs.every(x=>x.a.kind==='absent')?'अनुपस्थित':'अपूर्ण'}}
const showMark=a=>a.kind==='complete'?a.total:a.kind==='absent'?'अनुपस्थित':'—';
function wrapReport(titles,headerRows,rows,meta={}){return {titles,headerRows,rows,merges:[],rotate:[],freezeColumns:2,signatures:['वर्गशिक्षक स्वाक्षरी','मुख्याध्यापक स्वाक्षरी'],orientation:'landscape',...meta}}
export function buildProReport(data,{grade=8,division='A',subject='math',mode='marks',threshold=50,studentId='',synthetic=false}={}){
 if(!Object.hasOwn(REPORT_TYPES,mode))throw Error('अहवाल निवडा');
 if(!Number.isInteger(grade)||grade<2||grade>8||!['all','A','B','C','D'].includes(division)||!Object.hasOwn(SUBJECTS,subject))throw Error('वर्ग, तुकडी किंवा विषय चुकीचा');
 if(!Number.isFinite(threshold)||threshold<1||threshold>100)throw Error('सराव मर्यादा १ ते १०० असावी');
 const list=selected(data,grade,division),cfg=ASSESSMENT[subject][grade],n=cfg.maxima.length,head=(s=undefined)=>makeHead(data,grade,division,REPORT_TYPES[mode],s),filename='PAT-'+mode+'-'+grade+'-'+division+(mode==='marks'||mode==='analysis'||mode==='remedial'?'-'+subject:'');
 const common={filename,synthetic};
 if(mode==='marks'){
  // Exact original Hatchable three-level structure, with division, gender and status for unambiguous roster.
  const om=totalOf(cfg.maxima.slice(0,cfg.oralCount)),wm=totalOf(cfg.maxima.slice(cfg.oralCount)),fixed=['तुकडी','अ. क्र.','विद्यार्थ्याचे नाव','लिंग'];
  const h0=[...fixed,'अध्ययन निष्पत्ती क्र.',...cfg.codes,'अनुपस्थित','तोंडी / प्रात्यक्षिक गुण','लेखी गुण','एकूण गुण','स्थिती'];
  const h1=['','','','','प्रश्न क्र.',...cfg.maxima.map((_,i)=>i+1),'','१ ते '+cfg.oralCount,(cfg.oralCount+1)+' ते '+n,'१ ते '+n,''];
  const h2=['','','','','निर्धारित गुण',...cfg.maxima,'',om,wm,om+wm,''];
  const merges=[0,1,2,3,5+n,9+n].map(c=>({r:0,c,rs:3,cs:1}));
  const rows=list.map(r=>{const a=evaluate(r,subject);return [r.division,r.roll,r.name,r.gender==='Male'?'Male':r.gender==='Female'?'Female':'','',...a.marks,a.kind==='absent'?'होय':'नाही',a.oral,a.written,a.total,states[a.kind]]});
  const titles=head(subject);titles.unshift('राज्य शैक्षणिक संशोधन व प्रशिक्षण परिषद, महाराष्ट्र, पुणे - ३० | समग्र शिक्षा अंतर्गत');
  titles[2]='अध्ययन निष्पत्तीनिहाय व प्रश्ननिहाय गुणनोंदणी तक्ता';
  return wrapReport(titles,[h0,h1,h2],rows,{...common,merges,rotate:cfg.maxima.map((_,i)=>i+5),widths:[6,6,29,8,14,...Array(n).fill(6),9,10,9,9,10],freezeColumns:4,nameCols:[2],statusCols:[n+9],totals:[n+6,n+7,n+8],pageRows:17,kind:mode});
 }
 if(mode==='combined'){
  const maxes=Object.keys(SUBJECTS).map(s=>totalOf(ASSESSMENT[s][grade].maxima));
  return wrapReport(head(),[['तुकडी','अ. क्र.','विद्यार्थ्याचे नाव','लिंग',...Object.values(SUBJECTS).map((s,i)=>s+' / '+maxes[i]),'एकूण गुण','कमाल गुण','टक्केवारी (%)','स्थिती']],list.map(r=>{const v=rowTotals(r);return [r.division,r.roll,r.name,r.gender,...v.subs.map(x=>showMark(x.a)),v.earned,v.max,v.pct,v.kind]}),{...common,widths:[7,7,32,10,15,15,15,12,12,13,13],nameCols:[2],statusCols:[10],totals:[7,8,9],freezeColumns:4,pageRows:23,kind:mode});
 }
 if(mode==='individual'){
  const r=list.find(s=>s.id===studentId)||list[0];if(!r)return wrapReport(head(),[['विद्यार्थी']],[],{...common,kind:mode,orientation:'portrait',widths:[50]});
  const v=rowTotals(r);
  const titles=makeHead(data,grade,r.division,REPORT_TYPES[mode]);titles.push('विद्यार्थी : '+r.name+'  |  अनुक्रमांक : '+r.roll+'  |  लिंग : '+r.gender);
  const rows=v.subs.map(x=>[SUBJECTS[x.s],scorePair(x.a.oral,x.om),scorePair(x.a.written,x.wm),x.a.kind==='absent'?'अनुपस्थित':x.a.total===null?'अपूर्ण':scorePair(x.a.total,x.max),avgPct(x.a.total,x.max),states[x.a.kind]]);
  rows.push(['उपलब्ध विषयांचे एकूण','—','—',scorePair(v.earned,v.max),v.pct,v.kind]);
  return wrapReport(titles,[['विषय','तोंडी / प्रात्यक्षिक','लेखी','एकूण','टक्केवारी (%)','स्थिती']],rows,{...common,filename:filename+'-'+r.roll,orientation:'portrait',widths:[24,21,15,16,15,13],freezeColumns:1,signatures:['वर्गशिक्षक स्वाक्षरी','पालक स्वाक्षरी','मुख्याध्यापक स्वाक्षरी'],nameCols:[0],statusCols:[5],totals:[3,4],pageRows:10,kind:mode});
 }
 if(mode==='analysis'||mode==='remedial'){
  const records=list.map(r=>({r,a:evaluate(r,subject)})),complete=records.filter(x=>x.a.kind==='complete'),absent=records.filter(x=>x.a.kind==='absent').length;
  const titles=[...head(subject),'सराव मर्यादा : '+threshold+'% (शिक्षकाने निवडलेली; अधिकृत उत्तीर्ण निकष नाही)','पटसंख्या : '+list.length+' | पूर्ण : '+complete.length+' | अनुपस्थित : '+absent+' | बाकी : '+(list.length-complete.length-absent)];
  const raw=cfg.maxima.map((m,i)=>{const low=complete.filter(x=>x.a.marks[i]*100/m<threshold);return {i,low,avg:complete.length?avgPct(totalOf(complete.map(x=>x.a.marks[i])),m*complete.length):null,names:low.map(x=>x.r.division+'-'+x.r.roll+' '+x.r.name).join(', ')}});
  if(mode==='analysis')return wrapReport(titles,[['प्रश्न क्र.','अध्ययन निष्पत्ती क्र.','कमाल गुण','पूर्ण नोंदी','सरासरी %','सराव आवश्यक संख्या','अधिक सराव आवश्यक विद्यार्थी']],raw.map(x=>[x.i+1,cfg.codes[x.i],cfg.maxima[x.i],complete.length,x.avg,x.low.length,x.names||'—']),{...common,widths:[10,21,11,11,12,16,60],nameCols:[6],totals:[4,5],pageRows:8,kind:mode});
  return wrapReport(titles,[['प्रश्न / अध्ययन निष्पत्ती','अधिक सराव आवश्यक विद्यार्थी','नियोजित अध्यापन कृती','दिनांक','पुनर्मूल्यमापन नोंद']],raw.filter(x=>x.low.length).map(x=>[(x.i+1)+' / '+cfg.codes[x.i],x.names,'संबंधित कौशल्याचे पुनःस्पष्टीकरण, मार्गदर्शित सराव व स्वतंत्र कृती','','']),{...common,widths:[24,48,48,14,24],nameCols:[1,2],pageRows:6,kind:mode,emptyText:complete.length?'निवडलेल्या मर्यादेनुसार सराव आवश्यक विद्यार्थी नाहीत.':'पूर्ण गुणनोंद उपलब्ध नसल्याने आराखडा तयार झालेला नाही.'});
 }
 const titles=makeHead(data,0,'all',REPORT_TYPES.summary);titles.pop();titles.push('सरासरी फक्त पूर्ण गुणनोंद असलेल्या उपस्थित विद्यार्थ्यांची.');
 const rows=[];
 for(let g=2;g<=8;g++){
  const cls=selected(data,g,'all');
  for(const s of Object.keys(SUBJECTS)){const a=cls.map(r=>evaluate(r,s)),done=a.filter(x=>x.kind==='complete'),abs=a.filter(x=>x.kind==='absent').length;rows.push([g,SUBJECTS[s],cls.length,done.length,abs,cls.length-done.length-abs,done.length?avgPct(totalOf(done.map(x=>x.total)),done.length*totalOf(ASSESSMENT[s][g].maxima)):null])}
 }
 return wrapReport(titles,[['इयत्ता','विषय','पटसंख्या','पूर्ण गुणनोंद','अनुपस्थित','बाकी / अपूर्ण','सरासरी %']],rows,{...common,filename:'PAT-school-summary',widths:[10,22,15,18,16,18,17],nameCols:[1],totals:[6],pageRows:24,kind:mode});
}
