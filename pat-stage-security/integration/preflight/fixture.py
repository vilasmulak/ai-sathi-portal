"""Fixed fictional input for local tests. No real input accepted."""
import json,pathlib,sys
BASE=pathlib.Path(__file__).resolve().parents[2]
sys.path[:0]=[str(BASE/'migration')]
from test_audit import fixture,UDISE
from audit import audit
from prepare_input import prepare
s=fixture()
i={'format':'pat-private-binding-intent-v1','projectId':'demo-pat-preflight','uid':'synthetic-owner','email':'owner@example.invalid','udise':UDISE,'schoolId':s['school']['id'],'expectedCount':87,'sourceDigest':audit(s,UDISE,87)['canonical_sha256'],'grant':'lifetime-requested','productionWriteApproved':False,'identityStatus':'claimed-not-verified'}
print(json.dumps({'intent':i,'plans':prepare(i,s)},ensure_ascii=False,separators=(',',':')))
