#!/usr/bin/env python3
"""Local, read-only PAT full-snapshot validator; no network, writes, or PII in output."""
from collections import Counter
from datetime import datetime
import argparse, hashlib, json, pathlib, re, sys, uuid
SCHEMA=json.loads(pathlib.Path(__file__).with_name('assessment-schema.json').read_text(encoding='utf-8'))
SUBJECTS=SCHEMA['subjects']; OUTCOMES=SCHEMA['outcomeIds']
SECTIONS=('students','subject_marks','headers','first_students','outcome_levels','payment_requests','membership_ledger','portal_identities')
class AuditError(ValueError): pass
def need(ok, msg):
    if not ok: raise AuditError(msg)
def exact(obj, keys, label):
    need(isinstance(obj,dict) and set(obj)==set(keys.split()),label+': missing or unexpected fields')
def text(x,n=200): return isinstance(x,str) and 0<len(x.strip())<=n
def integer(x,low,high): return type(x) is int and low<=x<=high
def ident(x):
    try: return isinstance(x,str) and str(uuid.UUID(x))==x.lower()
    except (ValueError,AttributeError): return False
def timestamp(x,nullable=False):
    if x is None: return nullable
    try: return isinstance(x,str) and datetime.fromisoformat(x.replace('Z','+00:00')).tzinfo is not None
    except (ValueError,TypeError): return False
def unique(seen,key,label):
    need(key not in seen,label+': duplicate key');seen.add(key)
def year(x):return isinstance(x,str) and bool(re.fullmatch(r'20\d{2}-\d{2}',x)) and int(x[-2:])==(int(x[:4])+1)%100
def mark_array(x,g,subject,nullable,label):
    mx=SUBJECTS[subject][str(g)]['maxima']
    need((nullable and x is None) or (isinstance(x,list) and len(x)==len(mx) and all(v is None or integer(v,0,m) for v,m in zip(x,mx))),label+': invalid marks')
def canonical(s):
    data={k:v for k,v in s.items() if k!='exported_at'}
    for k in SECTIONS:
        data[k]=sorted(data[k],key=lambda v:json.dumps(v,ensure_ascii=False,sort_keys=True,separators=(',',':')))
    return json.dumps(data,ensure_ascii=False,sort_keys=True,separators=(',',':')).encode()
def audit(s,expected_udise,expected_count):
    exact(s,'format exported_at school students subject_marks headers first_students outcome_levels payment_requests membership_ledger portal_identities legacy_presence','snapshot')
    need(s['format']=='pat-full-school-export-v1' and timestamp(s['exported_at']),'snapshot: format/timestamp')
    school=s['school']
    exact(school,'id principal_user udise name created_at approved_until','school')
    need(ident(school['id']) and text(school['principal_user'],1024) and school['udise']==expected_udise and text(school['name']) and timestamp(school['created_at'],True) and timestamp(school['approved_until'],True),'school: identity/timestamps')
    sid=school['id']
    for section in SECTIONS:need(isinstance(s[section],list),section+': expected list')
    need(len(s['students'])==expected_count and len(s['students'])<=2000,'student count mismatch')
    legacy=s['legacy_presence'];exact(legacy,'schools students profiles','legacy')
    need(all(integer(v,0,2**31-1) for v in legacy.values()),'legacy: invalid counts')
    need(not any(legacy.values()),'legacy records exist; separate protected export required')
    ids={};keys=set();grades=Counter();genders=Counter();marathi=0;warnings=Counter()
    for i,r in enumerate(s['students'],1):
        label='student '+str(i);exact(r,'id school_id grade division roll name marks absent gender',label)
        g=r['grade'];need(ident(r['id']) and r['school_id']==sid and integer(g,2,8) and r['division'] in ('A','B','C','D') and integer(r['roll'],1,2147483647) and text(r['name']) and r['gender'] in (None,'Male','Female') and type(r['absent']) is bool,label+': invalid student')
        unique(keys,(g,r['division'],r['roll']),label);need(r['id'] not in ids,label+': duplicate UUID');ids[r['id']]=g
        mark_array(r['marks'],g,'marathi',True,label)
        grades[g]+=1;genders[r['gender'] or 'Unknown']+=1;marathi+=int(r['marks'] is not None)
        if r['gender'] is None:warnings['missing_gender_preserved']+=1
        if r['roll']>999999999:warnings['long_roll_preserved']+=1
        if r['absent'] and r['marks'] is not None:warnings['absent_with_marks_array_preserved']+=1
    first=set()
    for i,r in enumerate(s['first_students'],1):
        label='first-grade student '+str(i);exact(r,'id school_id division roll name',label)
        need(ident(r['id']) and r['school_id']==sid and r['division'] in ('A','B','C','D') and integer(r['roll'],1,2147483647) and text(r['name']),label+': invalid student')
        unique(first,(r['division'],r['roll']),label);need(r['id'] not in ids,label+': duplicate UUID');ids[r['id']]=1
    subjects=Counter();seen=set()
    for i,r in enumerate(s['subject_marks'],1):
        label='subject mark '+str(i);exact(r,'student_id subject marks absent',label)
        g=ids.get(r['student_id']);sub=r['subject'];need(g in range(2,9) and sub in ('math','eng') and type(r['absent']) is bool,label+': invalid student/subject')
        unique(seen,(r['student_id'],sub),label);mark_array(r['marks'],g,sub,False,label);subjects[sub]+=1
        if r['absent']:warnings['absent_with_marks_array_preserved']+=1
    seen=set()
    for i,r in enumerate(s['headers'],1):
        label='header '+str(i);exact(r,'school_id grade division details',label)
        need(r['school_id']==sid and integer(r['grade'],2,8) and r['division'] in ('A','B','C','D') and isinstance(r['details'],dict) and all(k in ('centre','teacher','mobile','date') and isinstance(v,str) and len(v)<=200 for k,v in r['details'].items()),label+': invalid header')
        unique(seen,(r['grade'],r['division']),label)
    seen=set()
    for i,r in enumerate(s['outcome_levels'],1):
        label='outcome '+str(i);exact(r,'school_id student_id academic_year grade subject term levels updated_at',label)
        g=ids.get(r['student_id']);need(g is not None and r['school_id']==sid and r['grade']==g and year(r['academic_year']) and integer(r['term'],1,2) and timestamp(r['updated_at']),label+': invalid outcome association')
        sub=r['subject'];valid=OUTCOMES.get(str(g),{}).get(sub)
        need(isinstance(valid,list) and isinstance(r['levels'],dict) and bool(r['levels']) and all(k in valid and (v is None or integer(v,1,4)) for k,v in r['levels'].items()),label+': invalid outcome levels')
        unique(seen,(r['student_id'],r['academic_year'],g,sub,r['term']),label)
    for section,fields in [('payment_requests','id school_id reference amount status created_at'),('membership_ledger','id school_id reference amount approved_by approved_at valid_until')]:
        seen=set();refs=set()
        for i,r in enumerate(s[section],1):
            label=section+' '+str(i);exact(r,fields,label)
            need(ident(r['id']) and r['school_id']==sid and text(r['reference'],4096) and type(r['amount']) is int and r['amount']==50,label+': invalid payment identity/amount')
            unique(seen,r['id'],label);unique(refs,r['reference'],label)
            if section=='payment_requests':need(r['status'] in ('pending','approved','rejected') and timestamp(r['created_at']),label+': invalid payment status/date')
            else:need(text(r['approved_by'],1024) and timestamp(r['approved_at']) and timestamp(r['valid_until']),label+': invalid ledger data')
    need(len(s['portal_identities'])<=1,'multiple account links')
    for r in s['portal_identities']:
        exact(r,'firebase_uid principal_user email linked_at','identity link')
        need(text(r['firebase_uid'],128) and r['principal_user']==school['principal_user'] and text(r['email'],320) and timestamp(r['linked_at']),'identity link: invalid association')
    return {'check':'read-only; not import authorization','pat_students':len(s['students']),'grades':dict(sorted(grades.items())),'gender_counts':dict(genders),'marathi_mark_rows':marathi,'math_mark_rows':subjects['math'],'english_mark_rows':subjects['eng'],'report_headers':len(s['headers']),'first_grade_students':len(s['first_students']),'outcome_records':len(s['outcome_levels']),'payment_requests':len(s['payment_requests']),'ledger_entries':len(s['membership_ledger']),'linked_accounts':len(s['portal_identities']),'lifetime_flag':bool(school['approved_until'] and school['approved_until'][:4]=='9999'),'warnings':dict(warnings),'canonical_sha256':hashlib.sha256(canonical(s)).hexdigest()}
def pairs(items):
    res={}
    for k,v in items:
        need(k not in res,'duplicate JSON field');res[k]=v
    return res
def load(path):
    p=pathlib.Path(path);need(p.stat().st_size<=30_000_000,'snapshot too large');s=json.loads(p.read_text(encoding='utf-8-sig'),object_pairs_hook=pairs)
    # Accept either raw snapshot or the documented one-row SELECT wrapper.
    if isinstance(s,dict) and set(s)=={'rows','count'}:
        need(s['count']==1 and isinstance(s['rows'],list) and len(s['rows'])==1 and isinstance(s['rows'][0],dict) and set(s['rows'][0])=={'snapshot'},'expected exactly one school row')
        s=s['rows'][0]['snapshot']
    return s
def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('snapshot');p.add_argument('--expected-udise',required=True);p.add_argument('--expected-count',type=int,required=True);p.add_argument('--compare',help='second private export for read-only comparison');a=p.parse_args()
    try:
        need(bool(re.fullmatch('[0-9]{11}',a.expected_udise)) and integer(a.expected_count,0,2000),'invalid expected values')
        s=load(a.snapshot);summary=audit(s,a.expected_udise,a.expected_count)
        if a.compare:
            t=load(a.compare);audit(t,a.expected_udise,a.expected_count)
            need(canonical(s)==canonical(t),'snapshots differ; stop cutover')
            summary['comparison']='exact canonical match (export timestamp excluded)'
        print(json.dumps(summary,ensure_ascii=False,indent=2));return 0
    except AuditError as e:print('FAIL: '+str(e),file=sys.stderr);return 1
    except (OSError,ValueError,TypeError,KeyError,AttributeError,OverflowError):print('FAIL: unreadable or invalid snapshot; details withheld',file=sys.stderr);return 1
if __name__=='__main__':raise SystemExit(main())
