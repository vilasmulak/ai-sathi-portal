"""Trusted administrator only. Use Application Default Credentials with google-cloud-firestore.
Merge subscription.rules with existing rules before enabling access.
Seed once using: python subscription-admin.py seed
Review pmPoshanRequests in Firebase. After verifying payment independently:
python subscription-admin.py approve UID 2027-12-31
Expiry includes that date in India. Revoke with: python subscription-admin.py revoke UID
No payment or renewal is automatic. Never upload credentials to the portal.
"""
import argparse,datetime as dt,subprocess
from zoneinfo import ZoneInfo
p=argparse.ArgumentParser(description=__doc__)
p.add_argument('action',choices=['seed','approve','revoke'])
p.add_argument('uid',nargs='?')
p.add_argument('end',nargs='?',type=dt.date.fromisoformat)
a=p.parse_args()
if a.action!='seed' and (not a.uid or '/' in a.uid):p.error('Firebase UID required')
if a.action=='approve' and not a.end:p.error('End date required')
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
        end=dt.datetime.combine(a.end+dt.timedelta(days=1),dt.time.min,ZoneInfo('Asia/Kolkata'))
        if end<=dt.datetime.now(dt.timezone.utc):p.error('Expired date')
        batch=db.batch()
        batch.set(sub,{'active':True,'expiresAt':end})
        batch.set(db.collection('pmPoshanRequests').document(a.uid),{'status':'approved'},merge=True)
        batch.commit()
