import {before,after,test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {existsSync} from 'node:fs';
const require=createRequire(import.meta.url),{chromium}=require('playwright');
let server,browser;
const origin='http://127.0.0.1:4173';
const routes={'/':new URL('./index.html',import.meta.url),'/local/ui.mjs':new URL('./ui.mjs',import.meta.url),'/local/fixtures.mjs':new URL('./fixtures.mjs',import.meta.url),'/local/mock-backend.mjs':new URL('./mock-backend.mjs',import.meta.url),'/membership.mjs':new URL('../membership.mjs',import.meta.url)};
before(async()=>{
 server=createServer(async(req,res)=>{
  const path=new URL(req.url,origin).pathname;
  if(path==='/app.mjs'){res.writeHead(200,{'Content-Type':'text/javascript'});res.end("import {mount} from '/local/ui.mjs';import {mock} from '/local/mock-backend.mjs';mount(mock());");return;}
  if(!routes[path]){res.writeHead(404);res.end();return;}
  res.writeHead(200,{'Content-Type':path==='/'?'text/html; charset=utf-8':'text/javascript; charset=utf-8'});res.end(await readFile(routes[path]));
 });
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(4173,'127.0.0.1',resolve);});
 const executablePath=process.env.CHROMIUM_PATH||(existsSync('/usr/lib/chromium/chromium')?'/usr/bin/chromium':undefined);
 browser=await chromium.launch({headless:true,executablePath,args:['--no-sandbox']});
});
after(async()=>{await browser?.close();if(server)await new Promise(r=>server.close(r));});
async function open(page,view='portal'){await page.goto(origin+'/?view='+view);await page.locator('#status').waitFor();}
async function clickAccount(page,name){await page.getByRole('button',{name,exact:true}).click();await page.locator('#account').waitFor({state:'visible'});}
async function logout(page){await page.locator('#logout').click();await page.locator('#guest').waitFor({state:'visible'});await page.waitForURL('**/?view=portal');}
async function pat(page){await page.locator('#open-pat').click();await page.waitForURL('**/?view=pat');}
async function enroll(page){await page.locator('#register').click();await page.locator('#pay-panel').waitFor({state:'visible'});}
async function request(page,utr){await page.locator('#utr').fill(utr);await page.getByRole('button',{name:'चाचणी मंजुरी विनंती'}).click();await page.locator('#payment-state').waitFor({state:'visible'});assert.match(await page.locator('#payment-state').innerText(),/प्रलंबित/);}
test('browser flow: one session, registration, approval, separation, lifetime, logout and unverified account',async()=>{
 const context=await browser.newContext({viewport:{width:390,height:844}}),page=await context.newPage();
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 try{
  await open(page);await page.locator('#guest').waitFor({state:'visible'});
  await clickAccount(page,'नमुना शाळा अ');await pat(page);await enroll(page);await request(page,'000000000001');
  assert.equal(await page.locator('#active-panel').isVisible(),false);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  await logout(page);await clickAccount(page,'नमुना शाळा ब');await pat(page);await enroll(page);await request(page,'000000000002');await logout(page);
  await clickAccount(page,'नमुना Admin');await pat(page);await page.locator('#requests .request').first().waitFor();assert.equal(await page.locator('#requests .request').count(),2);
  await page.locator('#requests .request').filter({hasText:'00000000001'}).getByRole('button',{name:'काल्पनिक पावती तपासून मंजूर'}).click();
  await page.waitForFunction(()=>document.querySelectorAll('#requests .request').length===1);
  await page.locator('#requests .request').getByRole('button',{name:'नामंजूर'}).click();await page.waitForFunction(()=>document.querySelectorAll('#requests .request').length===0);
  await logout(page);
  await clickAccount(page,'नमुना शाळा अ');await pat(page);await page.locator('#active-panel').waitFor({state:'visible'});assert.match(await page.locator('#member-state').innerText(),/सक्रिय/);
  await page.reload();await page.locator('#active-panel').waitFor({state:'visible'});await logout(page);
  await clickAccount(page,'नमुना शाळा ब');await pat(page);await page.locator('#payment-state').waitFor({state:'visible'});assert.match(await page.locator('#payment-state').innerText(),/नामंजूर/);assert.equal(await page.locator('#active-panel').isVisible(),false);await logout(page);
  await clickAccount(page,'आजीवन नमुना शाळा');await pat(page);await page.locator('#active-panel').waitFor({state:'visible'});assert.equal(await page.locator('#pay-panel').isVisible(),false);assert.match(await page.locator('#member-details').innerText(),/शुल्क ₹०/);await logout(page);
  await clickAccount(page,'अप्रमाणित खाते');assert.equal(await page.locator('#open-pat').isVisible(),false);await open(page,'pat');await page.locator('#verified').waitFor({state:'visible'});assert.equal(await page.locator('#customer').isVisible(),false);assert.match(await page.locator('#status').innerText(),/प्रमाणित नसल्याने/);await logout(page);
  assert.deepEqual(errors,[]);
 }finally{await context.close();}
});
test('browser flow: denied backend fails closed and exposes no previous school panel',async()=>{
 const context=await browser.newContext(),page=await context.newPage();
 try{
  await open(page);await clickAccount(page,'नमुना शाळा अ');await pat(page);await enroll(page);
  await page.evaluate(()=>localStorage.setItem('pat-ui-contract-test:disabled','yes'));
  await page.locator('#refresh').click();await page.waitForFunction(()=>document.getElementById('status').textContent.includes('प्रवेश नाकारला'));
  assert.equal(await page.locator('#customer').isVisible(),false);
  assert.equal(await page.locator('#admin').isVisible(),false);
  await logout(page);assert.equal(await page.locator('#account').isVisible(),false);
 }finally{await context.close();}
});
