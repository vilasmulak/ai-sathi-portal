#!/usr/bin/env python3
"""Private PAT read-projection planner. No cloud SDK, writes, or identity grants."""
import argparse, copy, hashlib, json, pathlib, sys
from collections import Counter
BASE=pathlib.Path(__file__).resolve().parents[2]
sys.path[:0]=[str(BASE/'migration'),str(BASE/'restore')]
from audit import audit, need, pairs, AuditError, SUBJECTS, canonical
from plan import build_plan as archive_plan, reconstruct as reconstruct_archive
ROOT='patPortalSchools'
SECTIONS=('students','first_students','subject_marks','headers','outcome_levels')
MAX_DOCS=400
def enc(x):return json.dumps(x,ensure_ascii=False,sort_keys=True,separators=(',',':')).encode()
def digest(x):return hashlib.sha256(enc(x)).hexdigest()
def project(snap,expected_udise,expected_count):
    info=audit(snap,expected_udise,expected_count)
    school=snap['school'];sid=school['id'].lower();root=ROOT+'/'+sid
    docs={}
    def add(section,key,data):
        path=f'{root}/{section}/{key}'
        need(path not in docs,'duplicate projected document ID')
        docs[path]=copy.deepcopy(data)
    for r in snap['students']:
        add('students',r['id'].lower(),{'id':r['id'],'grade':r['grade'],'division':r['division'],'roll':r['roll'],'name':r['name'],'gender':r['gender'],'marathi':{'marks':r['marks'],'absent':r['absent']}})
    for r in snap['first_students']:
        add('first_students',r['id'].lower(),{'id':r['id'],'grade':1,'division':r['division'],'roll':r['roll'],'name':r['name']})
    for r in snap['subject_marks']:
        add('subject_marks',r['student_id'].lower()+'~'+r['subject'],{'studentId':r['student_id'],'subject':r['subject'],'marks':r['marks'],'absent':r['absent']})
    for r in snap['headers']:
        # Report centre, teacher, date are necessary to prepare the report.
        # The contact number is kept in the sealed backup, not the initial projection.
        add('headers',str(r['grade'])+'~'+r['division'],{'grade':r['grade'],'division':r['division'],'details':{k:v for k,v in r['details'].items() if k in ('centre','teacher','date')}})
    for r in snap['outcome_levels']:
        key=digest([r['student_id'],r['academic_year'],r['grade'],r['subject'],r['term']])
        add('outcome_levels',key,{'studentId':r['student_id'],'academicYear':r['academic_year'],'grade':r['grade'],'subject':r['subject'],'term':r['term'],'levels':r['levels'],'updatedAt':r['updated_at']})
    counts={x:sum(path.startswith(root+'/'+x+'/') for path in docs) for x in SECTIONS}
    proof=digest(docs)
    docs[root]={'schema':'pat-portal-projection-v1','schoolId':sid,'udise':school['udise'],'name':school['name'],'state':'prepared','counts':counts,'projectionDigest':proof}
    need(len(docs)<=MAX_DOCS,'projection exceeds bounded atomic rehearsal')
    need(all(len(enc(doc))<=700000 for doc in docs.values()),'projection document too large')
    need(len(enc(docs))<=5_000_000,'projection exceeds atomic rehearsal size')
    return {'format':'pat-portal-projection-plan-v1','root':root,'documents':docs}
def validate(plan,snap,expected_udise,expected_count):
    need(plan==project(snap,expected_udise,expected_count),'projection differs from verified source')
    root=plan['root'];docs=plan['documents'];manifest=docs[root]
    need(manifest['state']=='prepared' and 'ownerUid' not in manifest,'unapproved owner grant')
    need(manifest['projectionDigest']==digest({k:v for k,v in docs.items() if k!=root}),'projection digest mismatch')
    for path in docs:
        if path==root:continue
        need(path.startswith(root+'/') and len(path.split('/'))==4 and path.split('/')[2] in SECTIONS,'projection contains unauthorized namespace')
    return True
def restore_private_memory(store,plan,snap,expected_udise,expected_count,fail=False):
    validate(plan,snap,expected_udise,expected_count)
    root=plan['root'];existing={p:v for p,v in store.items() if p==root or p.startswith(root+'/')}
    if existing:
        need(existing==plan['documents'],'partial/different destination; refuse overwrite')
        return 'already_prepared'
    need(not fail,'injected precommit failure')
    next_store=copy.deepcopy(store);next_store.update(copy.deepcopy(plan['documents']))
    store.clear();store.update(next_store);return 'prepared'
def totals(marks,absent,grade,subject):
    if absent:return {'state':'absent','oral':None,'written':None,'total':None}
    if marks is None:return {'state':'missing','oral':None,'written':None,'total':None}
    cut=SUBJECTS[subject][str(grade)]['oralCount']
    sums=lambda a:sum(a) if all(x is not None for x in a) else None
    return {'state':'complete' if all(x is not None for x in marks) else 'partial','oral':sums(marks[:cut]),'written':sums(marks[cut:]),'total':sums(marks)}
def report_summary(plan):
    root=plan['root'];docs=plan['documents']
    students={v['id']:v for p,v in docs.items() if p.startswith(root+'/students/')}
    markrows={(v['studentId'],v['subject']):v for p,v in docs.items() if p.startswith(root+'/subject_marks/')}
    result=Counter()
    by_grade=Counter();gender=Counter()
    for id,r in students.items():
        grade=r['grade'];by_grade[grade]+=1;gender[r['gender'] or 'Unknown']+=1
        for sub in ('marathi','math','eng'):
            if sub=='marathi':m=r['marathi']
            else:m=markrows.get((id,sub),{'marks':None,'absent':False})
            v=totals(m['marks'],m['absent'],grade,sub)
            result[f"{sub}_{v['state']}"]+=1
    return {'grade_counts':dict(sorted(by_grade.items())),'gender_counts':dict(gender),'subject_record_states':dict(sorted(result.items()))}
def preview(snap,expected_udise,expected_count):
    # Raw archival mapping remains exact and independently sealed.
    archive=archive_plan(snap,expected_udise,expected_count)
    need(canonical(reconstruct_archive(archive,expected_udise,expected_count))==canonical(snap),'sealed archive mismatch')
    plan=project(snap,expected_udise,expected_count);store={}
    first=restore_private_memory(store,plan,snap,expected_udise,expected_count)
    need(store==plan['documents'],'readback mismatch')
    repeat=restore_private_memory(store,plan,snap,expected_udise,expected_count)
    return {'archive_documents':len(archive['documents']),'archive_exact':True,'projection_documents':len(store),'section_counts':plan['documents'][plan['root']]['counts'],'projection_values_verified':True,'first_preview':first,'repeat_preview':repeat,'owner_binding_created':False,'membership_created':False,'public_access_enabled':False,'real_database_writes':0,'header_contact_numbers_excluded':sum('mobile' in r['details'] for r in snap['headers']),**report_summary(plan)}
def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('--synthetic-plan',action='store_true');p.add_argument('--private-stdin',action='store_true');p.add_argument('--expected-udise');p.add_argument('--expected-count',type=int);args=p.parse_args()
    try:
        if args.synthetic_plan:
            need(not args.private_stdin and args.expected_udise is None and args.expected_count is None,'synthetic mode accepts no real inputs')
            from test_audit import fixture,UDISE
            print(json.dumps(project(fixture(),UDISE,87),ensure_ascii=False,separators=(',',':')))
        else:
            need(args.private_stdin and args.expected_udise and args.expected_count is not None,'private preview requires verified school and count')
            raw=sys.stdin.read(30_000_001);need(len(raw)<=30_000_000,'input too large')
            s=json.loads(raw,object_pairs_hook=pairs)
            if isinstance(s,dict) and set(s)=={'rows','count'}:
                need(s['count']==1 and len(s['rows'])==1 and set(s['rows'][0])=={'snapshot'},'expected one snapshot')
                s=s['rows'][0]['snapshot']
                if isinstance(s,str):s=json.loads(s,object_pairs_hook=pairs)
            print(json.dumps(preview(s,args.expected_udise,args.expected_count),ensure_ascii=False,indent=2))
        return 0
    except (AuditError,ValueError,TypeError,KeyError,AttributeError):
        print('FAIL: projection validation failed; private details withheld',file=sys.stderr);return 1
if __name__=='__main__':raise SystemExit(main())
