import {test} from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {restoreCreateOnly,guardSynthetic} from './store.mjs';
const plan=JSON.parse(execFileSync(process.env.PAT_PYTHON||'python',['-B',fileURLToPath(new URL('plan.py',import.meta.url)),'--synthetic-emulator-plan'],{encoding:'utf8'}));
function mock(initial={},failCommit=false){
 const map=structuredClone(initial);
 const db={
  map,commits:0,
  doc(path){return {path,async get(){return {exists:Object.hasOwn(map,path),data:()=>structuredClone(map[path])};},async listCollections(){const ids=new Set(Object.keys(map).filter(k=>k.startsWith(path+'/')).map(k=>k.slice(path.length+1).split('/')[0]));return [...ids].map(id=>({id,async get(){return {docs:Object.keys(map).filter(k=>k.startsWith(path+'/'+id+'/')&&k.slice(path.length+id.length+2).split('/').length===1).map(p=>({ref:db.doc(p),data:()=>structuredClone(map[p])}))};}}));}};},
  batch(){const queue=[];return {create(ref,data){queue.push([ref.path,structuredClone(data)]);},async commit(){if(failCommit||queue.some(([p])=>Object.hasOwn(map,p)))throw Error('Atomic create failed');for(const [p,d] of queue)map[p]=d;db.commits++;}};}
 };
 return db;
}
test('actual adapter contract: create only, read back all 96 synthetic documents, idempotent retry',async()=>{const db=mock();const a=await restoreCreateOnly(db,plan);assert.deepEqual(a,{status:'created',documents:96});assert.deepEqual(await restoreCreateOnly(db,plan),{status:'already_restored',documents:96});assert.equal(db.commits,1);});
test('adapter refuses existing partial or changed data',async()=>{const db=mock({[plan.root]:plan.documents[plan.root]});await assert.rejects(restoreCreateOnly(db,plan));assert.equal(db.commits,0);assert.equal(Object.keys(db.map).length,1);});
test('adapter refuses failed commit and preserves other data',async()=>{const db=mock({'unrelated/test':{x:1}},true);await assert.rejects(restoreCreateOnly(db,plan));assert.deepEqual(db.map,{'unrelated/test':{x:1}});});
test('adapter refuses live-looking identity and path tampering',()=>{const p=structuredClone(plan);p.documents[p.root].sourceSchool.udise='12345678901';assert.throws(()=>guardSynthetic(p));const q=structuredClone(plan);q.documents['unrelated/doc']={source:{}};assert.throws(()=>guardSynthetic(q));});
test('adapter refuses unexpected nested records',async()=>{const docs=structuredClone(plan.documents);const p=Object.keys(docs).find(k=>k.includes('/students/'));docs[p+'/unknown/x']={source:{}};const db=mock(docs);await assert.rejects(restoreCreateOnly(db,plan));assert.equal(db.commits,0);});
