import {ASSESSMENT,SUBJECTS} from './pat-pilot-assessment.mjs';
import {REPORT_TYPES,buildProReport} from './report-model.mjs';
import {proWorkbook} from './pro-workbook.mjs';
export function mountReports({getData,synthetic=false,dirty=()=>false,authorize=async()=>true,onDenied=()=>{},root=document}){
 const $=id=>root.getElementById(id),el=(tag,v)=>{const e=root.createElement(tag);if(v!==undefined&&v!==null)e.textContent=String(v);return e};
 const option=(v,t)=>{const x=el('option',t);x.value=v;return x};
 let report=null,disposed=false,serial=0,actionBusy=false;
 function snapshot(mode=$('report-mode').value,studentId=$('report-student').value){return buildProReport(getData(),{grade:+$('report-grade').value,division:$('report-div').value,subject:$('report-subject').value,mode,threshold:+$('report-threshold').value,studentId,synthetic})}
 function list(){const g=+$('report-grade').value,d=$('report-div').value,p=$('report-student').value,students=getData().students.filter(r=>r.grade===g&&(d==='all'||r.division===d)).sort((a,b)=>a.division.localeCompare(b.division)||a.roll-b.roll);$('report-student').replaceChildren(...students.map(r=>option(r.id,r.division+' · '+r.roll+' — '+r.name)));if(students.some(r=>r.id===p))$('report-student').value=p;return students}
 function doc(r,rows=r.rows){const page=el('article');page.className='document '+r.kind+' '+r.orientation;const heading=el('div');heading.className='doc-heading';
  if(r.synthetic){const note=el('div','नमुना • काल्पनिक विद्यार्थी');note.className='sample-label';heading.append(note)}
  r.titles.forEach((s,i)=>{const h=el(i===1||r.kind==='marks'&&i===2?'h3':'p',s);if(i===0)h.className='exam-label';heading.append(h)});page.append(heading);
  const table=el('table');table.className='formal';const cg=el('colgroup'),widthSum=r.widths.reduce((a,b)=>a+b,0);for(const w of r.widths){const c=el('col');c.style.width=(100*w/widthSum).toFixed(3)+'%';cg.append(c)}table.append(cg);
  const thead=el('thead'),covered=new Set(),merges=new Map();for(const m of r.merges){merges.set(m.r+':'+m.c,m);for(let a=m.r;a<m.r+m.rs;a++)for(let b=m.c;b<m.c+m.cs;b++)if(a!==m.r||b!==m.c)covered.add(a+':'+b)}
  r.headerRows.forEach((row,i)=>{const tr=el('tr');row.forEach((v,j)=>{if(covered.has(i+':'+j))return;const th=el('th'),m=merges.get(i+':'+j);if(m){th.rowSpan=m.rs;th.colSpan=m.cs}if(i===0&&r.rotate.includes(j)){const x=el('span',v);x.className='vertical-code';th.append(x)}else th.textContent=String(v??'');tr.append(th)});thead.append(tr)});table.append(thead);
  const tbody=el('tbody');if(!rows.length){const tr=el('tr'),td=el('td',r.emptyText||'निवडलेल्या वर्गासाठी नोंदी उपलब्ध नाहीत.');td.colSpan=r.headerRows[0].length;tr.append(td);tbody.append(tr)}
  rows.forEach(row=>{const tr=el('tr');row.forEach((v,j)=>{const td=el('td',v===null?'—':v);if(r.nameCols?.includes(j))td.classList.add('namecell');if(r.totals?.includes(j))td.classList.add('totalcell');if(r.statusCols?.includes(j))td.classList.add(v==='पूर्ण'?'complete':v==='अनुपस्थित'?'absent':'incomplete');tr.append(td)});tbody.append(tr)});table.append(tbody);page.append(table);
  if(r.kind==='marks'){const p=el('p','— = गुणनोंद बाकी | ० = शून्य गुण | अनुपस्थित नोंद स्वतंत्र');p.className='legend';page.append(p)}
  const sig=el('footer');sig.className='signature';for(const v of r.signatures)sig.append(el('span',v));page.append(sig);return page
 }
 function refresh(){if(disposed)return;serial++;const mode=$('report-mode').value;const isSubject=['marks','analysis','remedial'].includes(mode);let students;try{students=list()}catch{report=null;onDenied();return}
  $('subject-wrap').hidden=!isSubject;$('student-wrap').hidden=mode!=='individual';$('threshold-wrap').hidden=!['analysis','remedial'].includes(mode);$('grade-wrap').hidden=mode==='summary';$('div-wrap').hidden=mode==='summary';$('all-print').hidden=mode!=='individual';$('all-xlsx').hidden=mode!=='individual';
  try{report=snapshot();$('report-preview').replaceChildren(doc(report));$('report-status').textContent=mode==='individual'?students.length+' विद्यार्थी उपलब्ध':report.rows.length+' नोंदी';$('print-report').disabled=false;$('export-report').disabled=false;$('all-print').disabled=!students.length;$('all-xlsx').disabled=!students.length}catch(err){report=null;$('report-preview').replaceChildren();$('report-status').textContent=err.message;$('print-report').disabled=$('export-report').disabled=$('all-print').disabled=$('all-xlsx').disabled=true}
 }
 function clearPrint(){$('print-stage').replaceChildren()}
 async function act(kind,all=false){
  if(disposed||actionBusy)return;
  if(dirty()){alert('प्रथम गुणनोंदीतील बदल जतन करा किंवा रद्द करा.');return}
  refresh();if(disposed||!report)return;
  const selected=all?allStudents():[report];if(!selected.length)return;
  const name=all?'PAT-Individual-All-'+$('report-grade').value+'-'+$('report-div').value:report.filename,stamp=serial;
  actionBusy=true;
  try{
   const ok=await authorize();
   if(disposed||stamp!==serial)return;
   if(!ok){onDenied();return}
   if(dirty())return;
   if(kind==='print'){try{print(selected)}finally{clearPrint()}}else saveFile(selected,name)
  }catch{if(!disposed&&stamp===serial)onDenied()}finally{actionBusy=false}
 }
 function saveFile(reports,name){const url=URL.createObjectURL(proWorkbook(reports)),a=el('a');a.href=url;a.download=name+'.xlsx';a.click();setTimeout(()=>URL.revokeObjectURL(url),1200)}
 function print(reports){const staging=$('print-stage');staging.replaceChildren();$('page-setup').textContent='@page{size:A4 '+reports[0].orientation+';margin:8mm 8mm 10mm}';for(const r of reports){const max=r.kind==='analysis'||r.kind==='remedial'?r.rows.length||1:r.pageRows||20;for(let i=0;i<Math.max(1,r.rows.length);i+=max)staging.append(doc(r,r.rows.slice(i,i+max)))}window.print()}
 function allStudents(){return list().map(r=>snapshot('individual',r.id))}
 $('report-mode').replaceChildren(...Object.entries(REPORT_TYPES).map(([v,t])=>option(v,t)));$('report-mode').value='marks';$('report-grade').replaceChildren(...[2,3,4,5,6,7,8].map(v=>option(v,'इयत्ता '+v)));$('report-grade').value='8';$('report-subject').replaceChildren(...Object.entries(SUBJECTS).map(([v,t])=>option(v,t)));$('report-subject').value='math';
 const controls=['report-mode','report-grade','report-div','report-subject','report-threshold','report-student'];for(const k of controls)$(k).onchange=refresh;
 $('print-report').onclick=()=>act('print');$('export-report').onclick=()=>act('xlsx');
 $('all-print').onclick=()=>act('print',true);$('all-xlsx').onclick=()=>act('xlsx',true);
 refresh();return {refresh,document:doc,snapshot,dispose(){disposed=true;serial++;report=null;for(const k of controls)$(k).onchange=null;for(const k of ['print-report','export-report','all-print','all-xlsx']){$(k).onclick=null;$(k).disabled=true}clearPrint();$('report-preview').replaceChildren();$('report-student').replaceChildren();$('report-status').textContent='';}};
}
