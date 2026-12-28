// REAL Firebase Auth + Firestore local emulator browser integration.
// No real project, real identity, credentials, payments, or pupil data.
import {before,after,test} from 'node:test';
import assert from 'node:assert/strict';
import {spawn,execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
import {existsSync} from 'node:fs';
import {initializeApp,deleteApp} from 'firebase-admin/app';
import {getAuth} from 'firebase-admin/auth';
import {getFirestore} from 'firebase-admin/firestore';
import {accounts,projectId} from './fixtures.mjs';
const require=createRequire(import.meta.url),{chromium}=require('playwright');
const origin='http://127.0.0.1:4173';
let server,browser,admin,db;
const timeout=20000;
function strictLocal(){
 if(projectId!=='demo-pat-stage'||process.env.FIREBASE_AUTH_EMULATOR_HOST!=='127.0.0.1:9099'||process.env.FIRESTORE_EMULATOR_HOST!=='127.0.0.1:8080')throw Error('Local demo auth and Firestore emulator required');
}
async function startServer(){
 server=spawn(process.execPath,[fileURLToPath(new URL('server.mjs',import.meta.url))],{stdio:['ignore','pipe','pipe'],env:process.env});
 await new Promise((resolve,reject)=>{
  let buffer='';
  const timer=setTimeout(()=>reject(Error('Local server startup timed out')),timeout);
  const done=()=>{clearTimeout(timer);resolve();};
  server.once('error',e=>{clearTimeout(timer);reject(e);});
  server.once('exit',code=>{clearTimeout(timer);reject(Error('Server exited '+code));});
  server.stdout.on('data',d=>{buffer+=d.toString();if(buffer.includes('Local synthetic test:'))done();});
  server.stderr.on('data',d=>{process.stderr.write(d);});
 });
 const response=await fetch(origin+'/');
 assert.equal(response.status,200);
 assert.match(response.headers.get('content-security-policy'),/connect-src http:\/\/127\.0\.0\.1:9099 http:\/\/127\.0\.0\.1:8080/);
}
before(async()=>{
 strictLocal();
 execFileSync(process.execPath,[fileURLToPath(new URL('seed.mjs',import.meta.url))],{stdio:'inherit'});
 admin=initializeApp({projectId},'pat-local-auth-e2e-observer');db=getFirestore(admin);
 const auth=getAuth(admin);
 for(const a of Object.values(accounts)){
  const actual=await auth.getUser(a.uid);
  assert.equal(actual.email,a.email);assert.equal(actual.emailVerified,a.emailVerified);
 }
 await startServer();
 const executablePath=process.env.CHROMIUM_PATH||(existsSync('/usr/lib/chromium/chromium')?'/usr/bin/chromium':undefined);
 browser=await chromium.launch({headless:true,executablePath,args:['--no-sandbox']});
},{timeout:90000});
after(async()=>{
 await browser?.close();if(server&&!server.killed)server.kill();if(admin)await deleteApp(admin);
});
async function contextWithNetworkGuard(viewport){
 const context=await browser.newContext({viewport,serviceWorkers:'block'});
 const external=[];
 await context.route('**/*',async route=>{
  const u=new URL(route.request().url());
  if(u.protocol==='http:'&&u.hostname==='127.0.0.1'&&['4173','8080','9099'].includes(u.port))return route.continue();
  external.push(u.origin);return route.abort();
 });
 const page=await context.newPage();page.setDefaultTimeout(timeout);
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 return {context,page,external,errors};
}
async function open(page,view='portal'){await page.goto(origin+'/?view='+view);await page.locator('#status').waitFor();}
async function guest(page){await page.locator('#guest').waitFor({state:'visible'});}
async function login(page,name){await page.getByRole('button',{name,exact:true}).click();await page.locator('#account').waitFor({state:'visible'});assert.equal(await page.locator('#account-name').innerText(),name);}
async function pat(page){await page.locator('#open-pat').click();await page.waitForURL('**/?view=pat');}
async function logout(page){await page.locator('#logout').click();await guest(page);await page.waitForURL('**/?view=portal');}
async function enroll(page){await page.locator('#register').click();await page.locator('#pay-panel').waitFor({state:'visible'});}
async function request(page,utr){await page.locator('#utr').fill(utr);await page.getByRole('button',{name:'चाचणी मंजुरी विनंती'}).click();await page.locator('#payment-state').waitFor({state:'visible'});assert.match(await page.locator('#payment-state').innerText(),/प्रलंबित/);}
async function read(collection,id){const d=await db.doc(collection+'/'+id).get();return d.exists?d.data():null;}
test('real SDK authentication: shared portal session, two schools, approval/decline, free lifetime, logout, unverified access',{timeout:150000},async()=>{
 const {context,page,external,errors}=await contextWithNetworkGuard({width:390,height:844});
 const A=accounts.schoolA,B=accounts.schoolB,L=accounts.lifetime,U=accounts.unverified,R=accounts.reviewer;
 try{
  await open(page,'pat');await guest(page);assert.equal(await page.locator('#customer').isVisible(),false);
  await login(page,A.label); // Direct PAT view from a logged-out guest.
  await enroll(page);await request(page,'000000000001');
  assert.match(await page.locator('#school-info').innerText(),/नमुना शाळा अ/);
  assert.equal(await page.locator('#active-panel').isVisible(),false);
  const pendingA=await read('patStagePaymentRequests',A.uid);assert.equal(pendingA.status,'pending');assert.equal(pendingA.amountINR,50);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  await logout(page);
  await login(page,B.label);await page.locator('#portal').waitFor({state:'visible'});await pat(page);
  // Same Firebase Auth session rehydrates after a real page navigation.
  await enroll(page);await request(page,'000000000002');assert.match(await page.locator('#school-info').innerText(),/नमुना शाळा ब/);
  assert.doesNotMatch(await page.locator('#school-info').innerText(),/नमुना शाळा अ/);
  await logout(page);
  await login(page,R.label);await pat(page);await page.locator('#requests .request').first().waitFor();
  assert.equal(await page.locator('#requests .request').count(),2);
  await page.locator('#requests .request').filter({hasText:'UDISE '+A.udise}).getByRole('button',{name:'काल्पनिक पावती तपासून मंजूर'}).click();
  await page.waitForFunction(()=>document.querySelectorAll('#requests .request').length===1);
  await page.locator('#requests .request').filter({hasText:'UDISE '+B.udise}).getByRole('button',{name:'नामंजूर'}).click();
  await page.waitForFunction(()=>document.querySelectorAll('#requests .request').length===0);
  const member=await read('patStageMemberships',A.uid);assert.equal(member.kind,'annual');assert.equal(member.years,1);
  assert.equal(member.approvedBy,R.uid);assert.equal((await read('patStageVerifiedPayments','000000000001')).uid,A.uid);
  assert.equal((await read('patStageSchoolClaims',A.udise)).uid,A.uid);
  assert.equal(await read('patStageMemberships',B.uid),null);assert.equal((await read('patStagePaymentRequests',B.uid)).status,'declined');
  await logout(page);
  await login(page,A.label);await pat(page);await page.locator('#active-panel').waitFor({state:'visible'});
  assert.match(await page.locator('#member-state').innerText(),/सक्रिय/);await page.reload();await page.locator('#active-panel').waitFor({state:'visible'});
  assert.match(await page.locator('#school-info').innerText(),/नमुना शाळा अ/);await logout(page);
  await open(page,'pat');await guest(page);assert.equal(await page.locator('#account').isVisible(),false);
  await login(page,B.label);await page.locator('#payment-state').waitFor({state:'visible'});
  assert.match(await page.locator('#payment-state').innerText(),/नामंजूर/);assert.equal(await page.locator('#active-panel').isVisible(),false);await logout(page);
  await login(page,L.label);await pat(page);await page.locator('#active-panel').waitFor({state:'visible'});
  assert.equal(await page.locator('#pay-panel').isVisible(),false);assert.match(await page.locator('#member-details').innerText(),/शुल्क ₹०/);
  assert.equal((await read('patStageMemberships',L.uid)).kind,'lifetime');
  assert.equal(await read('patStagePaymentRequests',L.uid),null);await logout(page);
  await login(page,U.label);assert.equal(await page.locator('#open-pat').isVisible(),false);
  await open(page,'pat');await page.locator('#verified').waitFor({state:'visible'});assert.match(await page.locator('#status').innerText(),/प्रमाणित नसल्याने/);
  assert.equal(await page.locator('#customer').isVisible(),false);assert.equal(await read('patStageEnrollments',U.uid),null);await logout(page);
  assert.deepEqual(external,[]);assert.deepEqual(errors,[]);
 }finally{await context.close();}
});
test('real emulator: disabled stage fails closed; independently opened browser context has no account',{timeout:90000},async()=>{
 const first=await contextWithNetworkGuard({width:1100,height:800}),second=await contextWithNetworkGuard({width:390,height:844});
 try{
  await open(first.page);await login(first.page,accounts.schoolA.label);await pat(first.page);await first.page.locator('#active-panel').waitFor({state:'visible'});
  await open(second.page,'pat');await guest(second.page);assert.equal(await second.page.locator('#customer').isVisible(),false);
  await db.doc('patStageConfig/current').update({enabled:false});
  await first.page.locator('#refresh').click();await first.page.waitForFunction(()=>document.getElementById('status').textContent.includes('प्रवेश नाकारला'));
  for(const id of ['#customer','#admin','#account','#active-panel'])assert.equal(await first.page.locator(id).isVisible(),false);
  assert.equal(await first.page.locator('#school-info').innerText(),'');
  await logout(first.page);assert.equal(await first.page.locator('#account').isVisible(),false);
  assert.deepEqual(first.external,[]);assert.deepEqual(second.external,[]);assert.deepEqual(first.errors,[]);assert.deepEqual(second.errors,[]);
 }finally{await db.doc('patStageConfig/current').update({enabled:true});await first.context.close();await second.context.close();}
});
