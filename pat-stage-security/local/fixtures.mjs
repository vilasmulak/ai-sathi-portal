// Shared synthetic fixtures. Never use these values in a real Firebase project.
export const projectId='demo-pat-stage';
export const password='LocalDemoOnly-2026!';
export const accounts=Object.freeze({
 schoolA:Object.freeze({uid:'demo-school-a',email:'school-a@example.invalid',schoolName:'नमुना शाळा अ',udise:'00000000001',label:'नमुना शाळा अ',emailVerified:true}),
 schoolB:Object.freeze({uid:'demo-school-b',email:'school-b@example.invalid',schoolName:'नमुना शाळा ब',udise:'00000000002',label:'नमुना शाळा ब',emailVerified:true}),
 lifetime:Object.freeze({uid:'demo-lifetime',email:'lifetime@example.invalid',schoolName:'आजीवन नमुना शाळा',udise:'00000000003',label:'आजीवन नमुना शाळा',emailVerified:true}),
 reviewer:Object.freeze({uid:'demo-reviewer',email:'reviewer@example.invalid',label:'नमुना Admin',emailVerified:true}),
 unverified:Object.freeze({uid:'demo-unverified',email:'unverified@example.invalid',schoolName:'अप्रमाणित नमुना शाळा',udise:'00000000004',label:'अप्रमाणित खाते',emailVerified:false})
});
export function fixtureFor(user){return Object.values(accounts).find(a=>a.uid===user?.uid&&a.email===user?.email)||null;}
export function assertLocal(location){
 if(location.protocol!=='http:'||!['127.0.0.1','localhost'].includes(location.hostname)||location.port!=='4173')throw Error('Local synthetic harness only');
}
