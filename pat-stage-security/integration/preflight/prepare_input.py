#!/usr/bin/env python3
"""Private, local input verification; emits a plan only to a parent process."""
import argparse,json,pathlib,sys
BASE=pathlib.Path(__file__).resolve().parents[2]
sys.path[:0]=[str(BASE/'migration'),str(BASE/'restore'),str(BASE/'integration'/'projection')]
from audit import audit,load,need,AuditError
from plan import build_plan as archive_plan
from projection import project
def prepare(intent,snapshot):
    s=audit(snapshot,intent['udise'],intent['expectedCount'])
    need(s['canonical_sha256']==intent['sourceDigest'],'source changed since review')
    need(snapshot['school']['id'].lower()==intent['schoolId'],'source school UUID mismatch')
    need(s['lifetime_flag'] is True,'source lifetime status mismatch; independently review')
    return {'archive':archive_plan(snapshot,intent['udise'],intent['expectedCount']),'projection':project(snapshot,intent['udise'],intent['expectedCount'])}
def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('--intent',required=True);p.add_argument('--snapshot',required=True);a=p.parse_args()
    try:
        intent=json.loads(pathlib.Path(a.intent).read_text(encoding='utf8'))
        print(json.dumps(prepare(intent,load(a.snapshot)),ensure_ascii=False,separators=(',',':')))
        return 0
    except Exception:
        print('FAIL: source/intent fingerprint or shape mismatch; no data returned',file=sys.stderr);return 1
if __name__=='__main__':raise SystemExit(main())
