import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {mount} from './ui.mjs';
import {mock} from './mock-backend.mjs';
const html=readFileSync(new URL('./index.html',import.meta.url),'utf8');
const ids=[...html.matchAll(/id="([^"]+)"/g)].map(m=>m[1]);
function memory(){const m=new Map();return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k)};}
function element(tag='div'){return {tag,children:[],textContent:'',hidden:false,disabled:false,value:'',className:'',append(...nodes){this.children.push(...nodes)},replaceChildren(...nodes){this.children=nodes}};}
function page(view,session,storage){
 const elements=Object.fromEntries(ids.map(id=>[id,element()]));
 const walk=(e)=>[e,...e.children.flatMap(walk)];
 const doc={getElementById:id=>elements[id],createElement:tag=>element(tag),querySelectorAll:tag=>Object.values(elements).flatMap(walk).filter(x=>x.tag===tag)};
 const loc={protocol:'http:',hostname:'127.0.0.1',port:'4173',search:'?view='+view,replace:s=>{loc.search=s;}};
 mount(mock(loc,session,storage),doc,loc);
 return {e:elements,loc,async click(id){await elements[id].onclick();await settle();},async login(name){const b=elements.choices.children.find(e=>e.textContent===name);await b.onclick();await settle();},async pay(utr){elements.utr.value=utr;elements['payment-form'].onsubmit({preventDefault(){}});await settle();}};
}
const settle=()=>new Promise(r=>setImmediate(r));
test('one synthetic portal session carries into PAT view and logout clears it',async()=>{
 const s=memory(),d=memory();let p=page('portal',s,d);await settle();
 assert.equal(p.e.guest.hidden,false);await p.login('नमुना शाळा अ');assert.equal(p.e.portal.hidden,false);
 p=page('pat',s,d);await settle();assert.equal(p.e.customer.hidden,false);assert.equal(p.e['register-panel'].hidden,false);
 await p.click('register');assert.equal(p.e['pay-panel'].hidden,false);await p.pay('000000000001');assert.match(p.e['payment-state'].textContent,/प्रलंबित/);assert.equal(p.e['active-panel'].hidden,true);
 await p.click('logout');assert.equal(p.loc.search,'?view=portal');assert.equal(p.e.account.hidden,true);
 p=page('pat',s,d);await settle();assert.equal(p.e.guest.hidden,false);
});
test('admin approves exactly one school; second school remains isolated',async()=>{
 const s=memory(),d=memory();let p=page('pat',s,d);await settle();
 await p.login('नमुना शाळा अ');await p.click('register');await p.pay('000000000001');await p.click('logout');
 await p.login('नमुना शाळा ब');await p.click('register');await p.pay('000000000002');await p.click('logout');
 await p.login('नमुना Admin');assert.equal(p.e.admin.hidden,false);assert.equal(p.e.requests.children.length,2);
 const row=p.e.requests.children[0];await row.children[2].children[0].onclick();await settle();
 assert.equal(p.e.requests.children.length,1);
 await p.e.requests.children[0].children[2].children[1].onclick();await settle();
 await p.click('logout');await p.login('नमुना शाळा अ');assert.equal(p.e['active-panel'].hidden,false);await p.click('logout');
 await p.login('नमुना शाळा ब');assert.equal(p.e['active-panel'].hidden,true);assert.match(p.e['payment-state'].textContent,/नामंजूर/);
});
test('lifetime never shows payment; unverified cannot enter PAT',async()=>{
 const s=memory(),d=memory();const p=page('pat',s,d);await settle();
 await p.login('आजीवन नमुना शाळा');assert.equal(p.e['active-panel'].hidden,false);assert.equal(p.e['pay-panel'].hidden,true);assert.match(p.e['member-details'].textContent,/शुल्क ₹०/);
 await p.click('logout');await p.login('अप्रमाणित खाते');assert.equal(p.e.customer.hidden,true);assert.equal(p.e['open-pat'].hidden,true);assert.match(p.e.status.textContent,/प्रमाणित नसल्याने/);
});
test('denied backend clears prior account view and invalid UTR does not submit',async()=>{
 const s=memory(),d=memory(),p=page('pat',s,d);await settle();await p.login('नमुना शाळा अ');await p.click('register');await p.pay('123');
 assert.match(p.e.status.textContent,/१२ अंकी/);assert.equal(p.e['payment-state'].hidden,true);
 d.setItem('pat-ui-contract-test:disabled','yes');await p.click('refresh');assert.equal(p.e.customer.hidden,true);assert.equal(p.e.account.hidden,true);assert.match(p.e.status.textContent,/प्रवेश नाकारला/);
});
test('non-loopback location cannot start UI',()=>{
 const loc={protocol:'https:',hostname:'aisathivilasmulak.in',port:'',search:''};assert.throws(()=>mount({}, {},loc),/Local synthetic harness only/);
});
