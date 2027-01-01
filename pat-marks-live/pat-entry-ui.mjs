import {ASSESSMENT,SUBJECTS} from './pat-pilot-assessment.mjs';
import {assess,states} from './pat-pilot-report.mjs';
import {entriesFor,fromInput,normalize,changed} from './entry-model.mjs';
export function mountEntry({data,initialOverlay=new Map(),save,root=document,confirmSave=window.confirm.bind(window)}){
 let overlay=initialOverlay,baseline=[],draft=[],busy=false,disposed=false,errors=new Map();
 const $=id=>root.getElementById(id),el=(tag,text='')=>{const n=root.createElement(tag);n.textContent=text;return n};
 const selection=()=>({grade:Number($('grade').value),division:$('division').value,subject:$('subject').value});
 const dirty=()=>draft.filter((r,i)=>changed(r,baseline[i]));
 function status(text){$('status').textContent=text}
 function state(){const pending=dirty().length;$('save').disabled=busy||disposed||!pending||!!errors.size;$('reset').disabled=busy||disposed||(!pending&&!errors.size);for(const id of ['grade','division','subject'])$(id).disabled=busy||disposed||pending>0||errors.size>0;$('pending').textContent=pending+' विद्यार्थी बदलले';}
 function updateRow(r,tr){const a=assess(r,ASSESSMENT[r.subject][r.grade]);for(const [name,v] of [['oral',a.oral],['written',a.written],['total',a.total],['kind',states[a.kind]]])tr.querySelector('[data-cell="'+name+'"]').textContent=v??'—'}
 function render(){
  if(disposed)return;
  const {grade,division,subject}=selection(),cfg=ASSESSMENT[subject][grade];baseline=entriesFor(data,overlay,grade,division,subject);draft=baseline.map(r=>({...r,marks:[...r.marks]}));errors.clear();
  $('count').textContent=baseline.length+' विद्यार्थी';const head=el('tr');for(const t of ['तुकडी','क्र.','विद्यार्थ्याचे नाव','अनुपस्थित',...cfg.maxima.map((m,i)=>'प्र. '+(i+1)+' / '+m),'तोंडी / '+cfg.maxima.slice(0,cfg.oralCount).reduce((a,b)=>a+b,0),'लेखी / '+cfg.maxima.slice(cfg.oralCount).reduce((a,b)=>a+b,0),'एकूण','स्थिती'])head.append(el('th',t));$('head').replaceChildren(head);
  const body=draft.map(r=>{const tr=el('tr');tr.append(el('td',r.division),el('td',r.roll),el('td',r.name));const absent=el('input');absent.type='checkbox';absent.checked=r.absent;absent.setAttribute('aria-label','अनुपस्थित '+r.name);const cell=el('td');cell.append(absent);tr.append(cell);const inputs=[];
   cfg.maxima.forEach((max,i)=>{const td=el('td'),input=el('input');input.type='text';input.inputMode='numeric';input.maxLength=3;input.value=r.marks[i]??'';input.disabled=r.absent;input.setAttribute('aria-label',r.name+' प्रश्न '+(i+1));input.title='कमाल '+max;input.className='score';inputs.push(input);td.append(input);tr.append(td);
    input.addEventListener('input',()=>{try{r.marks[i]=fromInput(input.value,max);errors.delete(r.id+'-'+i);input.removeAttribute('aria-invalid');input.classList.remove('invalid');status('बदल जतन करण्यासाठी खालील बटण वापरा.')}catch(e){errors.set(r.id+'-'+i,true);input.setAttribute('aria-invalid','true');input.classList.add('invalid');status(e.message)}updateRow(r,tr);state()});
    input.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();const next=inputs[i+1];if(next&&!next.disabled)next.focus();else tr.nextElementSibling?.querySelector('.score:not(:disabled)')?.focus()}});
   });
   absent.addEventListener('change',()=>{if(absent.checked&&r.marks.some(v=>v!==null)&&!confirmSave('या विद्यार्थ्याची सध्याची गुणनोंद रिकामी करून अनुपस्थित करायचे?')){absent.checked=false;return}r.absent=absent.checked;if(r.absent){r.marks=cfg.maxima.map(()=>null);inputs.forEach((v,i)=>{v.value='';v.classList.remove('invalid');v.removeAttribute('aria-invalid');errors.delete(r.id+'-'+i)})}inputs.forEach(v=>v.disabled=r.absent);updateRow(r,tr);state()});
   for(const name of ['oral','written','total','kind']){const td=el('td');td.dataset.cell=name;tr.append(td)}updateRow(r,tr);return tr});
  $('body').replaceChildren(...body);state();
 }
 for(const id of ['grade','division','subject'])$(id).onchange=render;
 $('reset').onclick=()=>{if(confirmSave('जतन न केलेले बदल रद्द करायचे?')){render();status('बदल रद्द केले.')}};
 $('save').onclick=async()=>{
  const updates=dirty();if(disposed||busy||errors.size||!updates.length)return;
  try{for(const r of updates)normalize(r.grade,r.subject,r.marks,r.absent)}catch(e){status(e.message);return}
  if(!confirmSave(updates.length+' विद्यार्थ्यांचे गुण जतन करायचे?'))return;
  busy=true;state();$('body').querySelectorAll('input').forEach(i=>i.disabled=true);
  try{
    const result=await save(updates);
    if(disposed)return;
    if(result.status==='saved'&&result.overlay){overlay=result.overlay;busy=false;render();status(result.saved+' विद्यार्थ्यांच्या नोंदी जतन झाल्या.');return}
    disposed=true;status('नोंद निश्चित नाही; '+(result.saved??0)+' नोंदींची पुष्टी मिळाली. पान पुन्हा उघडून सर्व्हरवरील नोंदी तपासा.'); 
  }catch{disposed=true;status('जतन करता आले नाही. पुन्हा उघडून सर्व्हरवरील नोंदी तपासा.')}
  busy=false;state();
 };
 render();
 return {isDirty:()=>dirty().length>0||errors.size>0||busy,dispose(){disposed=true;draft=[];baseline=[];errors.clear();overlay=new Map();for(const id of ['grade','division','subject'])$(id).onchange=null;$('save').onclick=null;$('reset').onclick=null;$('body').replaceChildren();$('head').replaceChildren();$('count').textContent='';$('pending').textContent='';$('status').textContent='';state()}};
}
