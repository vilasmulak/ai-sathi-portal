import {initializeApp,getApps,getApp} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js';
import {getAuth,onIdTokenChanged} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js';
import * as fs from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js';
import {firebaseConfig} from './cce-config.js';
import {createPortalAccess,firebaseServerReader} from './pat-pilot-access.mjs';
const $=id=>document.getElementById(id);
const app=getApps().length?getApp():initializeApp(firebaseConfig),auth=getAuth(app),db=fs.getFirestore(app);
const status=$('member-status'),gate=createPortalAccess({auth,readFromServer:firebaseServerReader(fs,db)});
let stamp=0;
function reset(){stamp++;gate.invalidate();$('amount').innerHTML='₹५० <small>/ शाळा / वर्ष</small>';$('pay-options').hidden=false;$('pat-return').hidden=true;$('login').hidden=true;$('refresh').hidden=true;$('closed').hidden=false;status.textContent='खाते तपासत आहोत…'}
async function refresh(){reset();const s=stamp,u=auth.currentUser;
 if(!u){$('login').hidden=false;status.textContent='आपल्या शाळेची स्थिती पाहण्यासाठी लॉगिन करा.';return}
 $('refresh').hidden=false;
 if(u.emailVerified!==true){status.textContent='ई-मेल पडताळणी आवश्यक. शुल्क भरू नका.';return}
 const p=await gate.check();if(s!==stamp||auth.currentUser!==u)return;
 if(p.active&&p.kind==='lifetime'){$('amount').textContent='₹० · आजीवन मोफत';$('pay-options').hidden=true;$('closed').hidden=true;$('pat-return').hidden=false;status.textContent='आपल्या शाळेचे आजीवन सदस्यत्व सक्रिय आहे. कोणतेही शुल्क भरायचे नाही.'}
 else status.textContent='नवीन PAT सदस्यत्वाची पडताळणी किंवा खासगी परवानगी उपलब्ध नाही. आत्ता शुल्क भरू नका.';
}
$('refresh').onclick=()=>void refresh();
onIdTokenChanged(auth,refresh,()=>{reset();status.textContent='खाते तपासता आले नाही; शुल्क बंद आहे.'});
document.addEventListener('visibilitychange',()=>document.visibilityState==='visible'?void refresh():reset());
window.addEventListener('pagehide',reset);