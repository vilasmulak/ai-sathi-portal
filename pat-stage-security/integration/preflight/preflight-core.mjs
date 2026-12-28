// Read-only private administrative preflight. No binding, rule publication,
// membership grant, writes, billing or deployment. No identity from profile UDISE.
import assert from 'node:assert/strict';
const uidPat=/^[A-Za-z0-9_-]{1,128}$/,uuidPat=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const sections=['students','first_students','subject_marks','headers','outcome_levels'];
const archiveSections=[...sections,'payment_requests','membership_ledger','portal_identities'];
const need=(x,condition)=>{if(!x)throw Error(condition)};
export function validateIntent(i,expectedProjectId){
 need(i?.format==='pat-private-binding-intent-v1'&&i.projectId===expectedProjectId,'WRONG_PROJECT');
 need(uidPat.test(i.uid)&&typeof i.email==='string'&&i.email.includes('@')&&/^\d{11}$/.test(i.udise)&&uuidPat.test(i.schoolId),'BAD_INTENT');
 need(Number.isInteger(i.expectedCount)&&i.expectedCount>=0&&i.expectedCount<=2000&&/^[0-9a-f]{64}$/.test(i.sourceDigest),'BAD_SOURCE_FINGERPRINT');
 need(i.grant==='lifetime-requested'&&i.productionWriteApproved===false&&i.identityStatus==='claimed-not-verified','UNEXPECTED_INTENT_STATE');
 return true;
}
function verifyPlan(plan,expectedRoot,allowed,expectedCount){
 need(plan?.root===expectedRoot&&plan?.documents&&Object.hasOwn(plan.documents,expectedRoot),'BAD_PLAN_ROOT');
 const paths=Object.keys(plan.documents),counts=Object.fromEntries(allowed.map(s=>[s,0]));
 need(paths.length<=400,'PLAN_TOO_LARGE');
 for(const p of paths){
  if(p===expectedRoot)continue;
  const parts=p.split('/');
  need(parts.length===4&&p.startsWith(expectedRoot+'/')&&allowed.includes(parts[2]),'FOREIGN_PATH');
  counts[parts[2]]++;
 }
 need(counts.students===expectedCount,'STUDENT_COUNT_MISMATCH');
 return counts;
}
async function destinationState(db,plan,sections){
 const root=plan.root;
 const actual={};
 const base=await db.get(root);if(base!==null)actual[root]=base;
 for(const s of sections){
  const rows=await db.list(root+'/'+s,401);
  need(Array.isArray(rows)&&rows.length<=400,'DESTINATION_TOO_LARGE');
  for(const r of rows){need(typeof r.path==='string'&&r.path.startsWith(root+'/'+s+'/')&&r.path.split('/').length===4,'UNEXPECTED_DESTINATION_PATH');need(!Object.hasOwn(actual,r.path),'DUPLICATE_DESTINATION_PATH');actual[r.path]=r.data}
 }
 if(Object.keys(actual).length===0)return 'empty';
 try{assert.deepEqual(actual,plan.documents)}catch{throw Error('DESTINATION_CONFLICT_OR_PARTIAL')}
 return 'exact-prepared';
}
export async function preflight({intent,plans,expectedProjectId,auth,db}){
 validateIntent(intent,expectedProjectId);
 const ar=plans.archive,pr=plans.projection;
 verifyPlan(ar,'patRestoreRehearsals/'+intent.schoolId,archiveSections,intent.expectedCount);
 const counts=verifyPlan(pr,'patPortalSchools/'+intent.schoolId,sections,intent.expectedCount);
 need(ar.documents[ar.root].sourceDigest===intent.sourceDigest&&ar.documents[ar.root].state==='sealed'&&ar.documents[ar.root].accessEnabled===false,'UNSEALED_ARCHIVE');
 const school=pr.documents[pr.root];need(school.state==='prepared'&&school.schoolId===intent.schoolId&&school.udise===intent.udise&&!Object.hasOwn(school,'ownerUid'),'UNAPPROVED_PROJECTION_OWNER');
 const u=await auth.getUser(intent.uid);
 need(u?.uid===intent.uid&&typeof u.email==='string'&&u.email.toLowerCase()===intent.email.toLowerCase()&&u.emailVerified===true&&u.disabled===false,'IDENTITY_NOT_VERIFIED');
 const config=await db.get('patPortalConfig/current');
 need(config===null||config.enabled===false,'PAT_ACCESS_NOT_DISABLED');
 // Existing profile is display only. Never use editable school name/UDISE as ownership.
 const [binding,claim,membership]=await Promise.all([
  db.get('patPortalBindings/'+intent.uid),db.get('patPortalSchoolClaims/'+intent.udise),db.get('patPortalMemberships/'+intent.schoolId)
 ]);
 need(binding===null&&claim===null&&membership===null,'EXISTING_BINDING_CLAIM_OR_MEMBERSHIP');
 const archiveState=await destinationState(db,ar,archiveSections);
 const projectionState=await destinationState(db,pr,sections);
 return {status:'read-only-preflight-passed',identityMatch:true,emailVerified:true,accountEnabled:true,schoolOwnershipIndependentReviewStillRequired:true,archiveState,projectionState,students:counts.students,projectionDocuments:Object.keys(pr.documents).length,archiveDocuments:Object.keys(ar.documents).length,configDisabled:true,productionWrites:0,readyForOwnerApproval:false,liveRulesFreshnessReviewStillRequired:true};
}
