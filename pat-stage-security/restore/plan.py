#!/usr/bin/env python3
"""PAT preservation mapping and atomic local rehearsal. No Firebase or file writes."""
import argparse, copy, hashlib, json, pathlib, re, sys
sys.path.insert(0,str(pathlib.Path(__file__).resolve().parents[1]/'migration'))
from audit import audit, canonical, need, exact, SECTIONS, load, AuditError
MAX_DOCS=400
MAX_DOC_BYTES=700_000
MAX_PLAN_BYTES=5_000_000
COLLECTION='patRestoreRehearsals'
def digest(x):return hashlib.sha256(x).hexdigest()
def encoded(x):return json.dumps(x,ensure_ascii=False,sort_keys=True,separators=(',',':')).encode('utf-8')
def stable_id(section,row):
    if section in ('students','first_students','payment_requests','membership_ledger'):return row['id'].lower()
    if section=='subject_marks':return row['student_id'].lower()+'~'+row['subject']
    if section=='headers':return str(row['grade'])+'~'+row['division']
    if section=='outcome_levels':return digest(encoded([row[k] for k in ('student_id','academic_year','grade','subject','term')]))
    if section=='portal_identities':return digest(encoded(row['firebase_uid']))
    raise AuditError('unknown section')
def build_plan(snapshot,expected_udise,expected_count):
    result=audit(snapshot,expected_udise,expected_count)
    root=COLLECTION+'/'+snapshot['school']['id'].lower()
    contents={root:{'schema':'pat-restore-rehearsal-v1','state':'sealed','accessEnabled':False,'sourceSchool':copy.deepcopy(snapshot['school']),'sourceFormat':snapshot['format'],'sourceExportedAt':snapshot['exported_at'],'sourceLegacyPresence':copy.deepcopy(snapshot['legacy_presence']),'sourceDigest':result['canonical_sha256'],'counts':{k:len(snapshot[k]) for k in SECTIONS}}}
    for section in SECTIONS:
        for row in snapshot[section]:
            path=root+'/'+section+'/'+stable_id(section,row)
            need(path not in contents,'duplicate target document')
            contents[path]={'source':copy.deepcopy(row)}
    need(len(contents)<=MAX_DOCS,'atomic rehearsal document limit exceeded; no write')
    need(all(len(encoded(v))<=MAX_DOC_BYTES for v in contents.values()),'document size limit exceeded')
    need(len(encoded(contents))<=MAX_PLAN_BYTES,'atomic rehearsal size limit exceeded')
    return {'format':'pat-restore-plan-v1','root':root,'documents':contents}
def reconstruct(plan,expected_udise,expected_count):
    exact(plan,'format root documents','plan')
    root=plan['root'];docs=plan['documents']
    need(plan['format']=='pat-restore-plan-v1' and isinstance(root,str) and re.fullmatch(COLLECTION+r'/[0-9a-f-]{36}',root) and isinstance(docs,dict) and root in docs,'bad plan root/format')
    m=docs[root]
    exact(m,'schema state accessEnabled sourceSchool sourceFormat sourceExportedAt sourceLegacyPresence sourceDigest counts','manifest')
    need(m['schema']=='pat-restore-rehearsal-v1' and m['state']=='sealed' and m['accessEnabled'] is False,'restore manifests cannot grant access')
    need(m['sourceSchool']['id'].lower()==root.split('/')[1],'manifest UUID mismatch')
    snapshot={'format':m['sourceFormat'],'exported_at':m['sourceExportedAt'],'school':copy.deepcopy(m['sourceSchool']),'legacy_presence':copy.deepcopy(m['sourceLegacyPresence']),**{k:[] for k in SECTIONS}}
    for path,doc in docs.items():
        if path==root:continue
        need(isinstance(path,str) and path.startswith(root+'/'),'foreign school document')
        relative=path[len(root)+1:].split('/')
        need(len(relative)==2 and relative[0] in SECTIONS,'unknown document path')
        section,id=relative
        exact(doc,'source','document')
        row=doc['source']
        need(stable_id(section,row)==id,'document identity mismatch')
        snapshot[section].append(copy.deepcopy(row))
    check=audit(snapshot,expected_udise,expected_count)
    need(m['sourceDigest']==check['canonical_sha256'],'reconstructed content hash mismatch')
    need(m['counts']=={k:len(snapshot[k]) for k in SECTIONS},'manifest counts mismatch')
    rebuild=build_plan(snapshot,expected_udise,expected_count)
    need(rebuild['documents']==docs,'document structure drift')
    return snapshot
def restore_memory(store,plan,expected_udise,expected_count,fail_before_commit=False):
    """Create-only atomic rehearsal with an in-memory store; no production adapter."""
    source=reconstruct(plan,expected_udise,expected_count)
    root=plan['root'];existing={k:v for k,v in store.items() if k==root or k.startswith(root+'/')}
    if existing:
        other=reconstruct({'format':plan['format'],'root':root,'documents':existing},expected_udise,expected_count)
        need(canonical(source)==canonical(other),'destination conflict; no overwrite')
        return 'already_restored'
    proposed=copy.deepcopy(plan['documents'])
    if fail_before_commit:raise AuditError('injected failure before commit; nothing changed')
    combined=copy.deepcopy(store);combined.update(proposed)
    store.clear();store.update(combined)
    return 'created'
def preview(snapshot,expected_udise,expected_count):
    plan=build_plan(snapshot,expected_udise,expected_count);db={}
    first=restore_memory(db,plan,expected_udise,expected_count)
    result=reconstruct({'format':plan['format'],'root':plan['root'],'documents':db},expected_udise,expected_count)
    need(canonical(result)==canonical(snapshot),'roundtrip mismatch')
    second=restore_memory(db,plan,expected_udise,expected_count)
    need(second=='already_restored','duplicate protection failed')
    return {'first_restore':first,'second_restore':second,'school_data_equal':True,'documents':len(db),'students':len(result['students']),'first_grade_students':len(result['first_students']),'subject_marks':len(result['subject_marks']),'outcome_records':len(result['outcome_levels']),'report_headers':len(result['headers']),'access_enabled':False,'real_database_writes':0}
def synthetic_plan():
    # Use only the fixed fictitious test fixture from the previous audit.
    from test_audit import fixture,UDISE
    return build_plan(fixture(),UDISE,87)
def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('--synthetic-emulator-plan',action='store_true',help='Print the fixed synthetic fixture only');p.add_argument('--private-preview');p.add_argument('--expected-udise');p.add_argument('--expected-count',type=int);a=p.parse_args()
    try:
        if a.synthetic_emulator_plan:
            need(a.private_preview is None and a.expected_udise is None and a.expected_count is None,'synthetic export cannot accept private inputs')
            print(json.dumps(synthetic_plan(),ensure_ascii=False,separators=(',',':')))
        else:
            need(a.private_preview and a.expected_udise and re.fullmatch(r'[0-9]{11}',a.expected_udise) and a.expected_count is not None,'private preview needs path, verified UDISE and count')
            print(json.dumps(preview(load(a.private_preview),a.expected_udise,a.expected_count),ensure_ascii=False,indent=2))
        return 0
    except AuditError as e:print('FAIL: '+str(e),file=sys.stderr);return 1
    except Exception:print('FAIL: invalid rehearsal input; details withheld',file=sys.stderr);return 1
if __name__=='__main__':raise SystemExit(main())
