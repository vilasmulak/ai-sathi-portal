"""Trusted administrator only. Use Application Default Credentials with google-cloud-firestore.
Merge subscription.rules with existing rules before enabling access.
Seed once using: python subscription-admin.py seed
Review pmPoshanRequests in Firebase. After verifying INR 299 payment independently:
python subscription-admin.py approve UID VERIFIED_UTR
Annual access starts at approval. Revoke with: python subscription-admin.py revoke UID
No payment or renewal is automatic. Never upload credentials to the portal.
"""
import argparse,datetime as dt,subprocess
from zoneinfo import ZoneInfo
p=argparse.ArgumentParser(description=__doc__)
p.add_argument('action',choices=['seed','approve','revoke'])
p.add_argument('uid',nargs='?')
def annual_end(start):
    try:return start.replace(year=start.year+1)
    except ValueError:return start.replace(year=start.year+1,day=28)
p.add_argument('verified_utr',nargs='?')
a=p.parse_args()
if a.action!='seed' and (not a.uid or '/' in a.uid):p.error('Firebase UID required')

from google.cloud import firestore
db=firestore.Client(project='ai-sathi-portal')
if a.action=='seed':
    data=subprocess.check_output(['git','show','a402b1a29a29f3c79d7c53363f078ac0de2e89f7:pm-poshan/blank.xlsx'])
    if len(data)!=625172 or not data.startswith(b'PK'):raise ValueError('Unexpected template')
    db.document('pmPoshanTemplates/year2026').create({'workbook':data})
else:
    sub=db.collection('pmPoshanSubscriptions').document(a.uid)
    if a.action=='revoke':sub.update({'active':False})
    else:
        request=db.collection('pmPoshanRequests').document(a.uid)
        @firestore.transactional
        def approve(tx):
            info=request.get(transaction=tx).to_dict() or {}
            if (info.get('status'),info.get('amountINR'),info.get('months'))!=('pending',299,12):
                raise ValueError('Pending INR 299 annual request required')
            utr=a.verified_utr or ''
            if len(utr)!=12 or not utr.isascii() or not utr.isdigit() or info.get('utr')!=utr:
                raise ValueError('Verified bank UTR must match pending request')
            receipt=db.collection('pmPoshanVerifiedPayments').document(utr)
            if receipt.get(transaction=tx).exists:raise ValueError('UTR already approved')
            start=dt.datetime.now(ZoneInfo('Asia/Kolkata'))
            old=sub.get(transaction=tx).to_dict() or {}
            if old.get('active') and old.get('expiresAt')>start:raise ValueError('Already active')
            tx.create(receipt,{'uid':a.uid,'verifiedAt':start,'amountINR':299})
            tx.set(sub,{'active':True,'startsAt':start,'expiresAt':annual_end(start),'amountINR':299,'months':12})
            tx.update(request,{'status':'approved'})
        approve(db.transaction())
