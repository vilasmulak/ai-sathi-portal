// Draft only; never import into the live checkout until production access and rules are approved.
// User-approved fee, matching the verified AI Sathi UPI recipient.
export const PAT_OFFER=Object.freeze({service:'pat',amountINR:50,currency:'INR',term:'annual',upi:'9420474977-2@axl',payee:'Nila Vilas Mulak',paymentEnabled:false});
export const LEDGERS=Object.freeze(['patStageVerifiedPayments','ccePaymentRefs','pmPoshanVerifiedPayments']);
export function checkoutUri({offering=PAT_OFFER,verifiedEmail,schoolReady,publicAccessReady,receiptRulesReady,lifetime}={}){
 if(offering.paymentEnabled!==true||offering.service!=='pat'||offering.amountINR!==50||offering.upi!==PAT_OFFER.upi||offering.payee!==PAT_OFFER.payee||offering.currency!=='INR'||offering.term!=='annual'||verifiedEmail!==true||schoolReady!==true||publicAccessReady!==true||receiptRulesReady!==true||lifetime!==false)return null;
 return 'upi://pay?'+new URLSearchParams({pa:offering.upi,pn:offering.payee,am:'50.00',cu:'INR',tn:'PAT Smart Reporter annual membership'}).toString();
}
// Admin preflight only. This is not a production uniqueness lock: full atomic rules/server enforcement is still required.
export async function checkUnusedReceipt({utr,readLedger,bankDepositConfirmed,amountINR,service}={}){
 if(!/^\d{12}$/.test(utr||'')||bankDepositConfirmed!==true||amountINR!==50||service!=='pat')return false;
 try{return (await Promise.all(LEDGERS.map(ledger=>readLedger(ledger,utr)))).every(x=>x===null)}catch{return false}
}

