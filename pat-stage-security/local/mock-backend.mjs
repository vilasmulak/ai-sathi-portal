// Browser UI contract mock, used ONLY by browser.test.mjs, not bundled by local/server.mjs.
// Synthetic, isolated browser storage; intentionally not a Firebase security test.
import {accounts,fixtureFor,assertLocal} from './fixtures.mjs';
import {membershipState,price} from '../membership.mjs';
export function mock(loc=location,session=sessionStorage,storage=localStorage){
 assertLocal(loc);
 const prefix='pat-ui-contract-test:',read=()=>JSON.parse(storage.getItem(prefix+'records')||'{}'),write=d=>storage.setItem(prefix+'records',JSON.stringify(d));
 let cb;
 const current=()=>accounts[session.getItem(prefix+'account')]||null;
 const emit=()=>queueMicrotask(()=>cb(current()));
 const guard=u=>{const f=fixtureFor(u);if(!f||current()?.uid!==u.uid||u.emailVerified!==true||storage.getItem(prefix+'disabled')==='yes')throw Error('Denied');return f;};
 return {
  observe(fn){cb=fn;emit();},
  async login(key){if(!Object.hasOwn(accounts,key))throw Error('invalid');session.setItem(prefix+'account',key);emit();},
  async logout(){session.removeItem(prefix+'account');emit();},
  async snapshot(u){
   const f=guard(u),d=read();
   if(f.uid===accounts.reviewer.uid)return {admin:true,requests:Object.values(d).filter(x=>x.payment?.status==='pending').map(x=>x.payment)};
   if(f.uid===accounts.lifetime.uid)return {enrollment:{schoolName:f.schoolName,udise:f.udise},membership:{kind:'lifetime'},payment:null};
   return d[u.uid]||{};
  },
  async register(u){const f=guard(u),d=read();if(!f.udise||d[u.uid])throw Error('Invalid');d[u.uid]={enrollment:{schoolName:f.schoolName,udise:f.udise}};write(d);},
  async request(u,utr){const f=guard(u),d=read(),r=d[u.uid];if(!r?.enrollment||r.payment?.status==='pending'||!/^\d{12}$/.test(utr)||Object.values(d).some(x=>x.payment?.status==='approved'&&x.payment.utr===utr))throw Error('Invalid');r.payment={uid:u.uid,udise:f.udise,utr,amountINR:price,status:'pending'};write(d);},
  async review(u,uid,approve,verified){guard(u);if(u.uid!==accounts.reviewer.uid||uid===u.uid)throw Error('Denied');const d=read(),r=d[uid];if(!r?.payment||r.payment.status!=='pending'||(approve&&!verified))throw Error('Invalid');r.payment.status=approve?'approved':'declined';if(approve)r.membership={kind:'annual',anchor:membershipState(r.membership).active?r.membership.anchor:Date.now(),years:membershipState(r.membership).active?r.membership.years+1:1};write(d);}
 };
}
