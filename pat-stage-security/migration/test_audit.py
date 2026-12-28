import copy, json, tempfile, unittest, uuid
from pathlib import Path
from audit import audit, canonical, load, AuditError, OUTCOMES, SUBJECTS
UDISE='00000000009';TIME='2026-12-01T00:00:00+00:00'
ID=lambda n:str(uuid.UUID(int=n))
def fixture(count=87):
    sid=ID(1)
    school={'id':sid,'principal_user':'synthetic-principal','udise':UDISE,'name':'Synthetic School','created_at':TIME,'approved_until':'9999-12-31T00:00:00+00:00'}
    rows=[]
    for i in range(count):
        grade=2+i%7;roll=i//7+1
        rows.append({'id':ID(100+i),'school_id':sid,'grade':grade,'division':'A','roll':roll,'name':'Synthetic '+str(i+1),'marks':None,'absent':False,'gender':'Male' if i%2 else 'Female'})
    eight=next(x for x in rows if x['grade']==8)
    eight['marks']=[None]+SUBJECTS['marathi']['8']['maxima'][1:]
    subject_marks=[{'student_id':eight['id'],'subject':sub,'marks':SUBJECTS[sub]['8']['maxima'][:],'absent':False} for sub in ('math','eng')]
    first={'id':ID(2),'school_id':sid,'division':'A','roll':1,'name':'Synthetic First'}
    sub=next(iter(OUTCOMES['1']));oid=OUTCOMES['1'][sub][0]
    return {'format':'pat-full-school-export-v1','exported_at':TIME,'school':school,'students':rows,'subject_marks':subject_marks,'headers':[{'school_id':sid,'grade':8,'division':'A','details':{'centre':'Synthetic Centre','teacher':'Synthetic Teacher','date':'2026-12-01'}}],'first_students':[first],'outcome_levels':[{'school_id':sid,'student_id':first['id'],'academic_year':'2026-27','grade':1,'subject':sub,'term':1,'levels':{oid:3},'updated_at':TIME}],'payment_requests':[{'id':ID(3),'school_id':sid,'reference':'SYNTHETIC-PREVIOUS-REF','amount':50,'status':'approved','created_at':TIME}],'membership_ledger':[{'id':ID(4),'school_id':sid,'reference':'SYNTHETIC-PREVIOUS-REF','amount':50,'approved_by':'synthetic-admin','approved_at':TIME,'valid_until':'2027-12-01T00:00:00+00:00'}],'portal_identities':[{'firebase_uid':'synthetic-firebase-uid','principal_user':'synthetic-principal','email':'school@example.invalid','linked_at':TIME}],'legacy_presence':{'schools':0,'students':0,'profiles':0}}
class AuditTests(unittest.TestCase):
    def test_87_students_all_sections(self):
        s=fixture();r=audit(s,UDISE,87)
        self.assertEqual(r['pat_students'],87);self.assertEqual(sum(r['grades'].values()),87)
        self.assertEqual((r['marathi_mark_rows'],r['math_mark_rows'],r['english_mark_rows']), (1,1,1))
        self.assertEqual((r['first_grade_students'],r['outcome_records'],r['report_headers'],r['ledger_entries'],r['linked_accounts']), (1,1,1,1,1));self.assertTrue(r['lifetime_flag'])
        self.assertNotIn('Synthetic',json.dumps(r));self.assertNotIn(UDISE,json.dumps(r))
    def test_exact_reconciliation_ignores_order_only_and_export_time(self):
        s=fixture();t=copy.deepcopy(s);t['students'].reverse();t['exported_at']='2026-12-28T00:00:00Z';self.assertEqual(canonical(s),canonical(t))
        t['students'][0]['name']='Changed Synthetic';self.assertNotEqual(canonical(s),canonical(t))
    def test_wrong_school_or_count(self):
        for udise,n in [('00000000008',87),(UDISE,86)]:
            with self.assertRaises(AuditError):audit(fixture(),udise,n)
    def test_legacy_backup_cannot_pass_as_complete(self):
        s=fixture();s['format']='pat-school-backup-v1';del s['outcome_levels']
        with self.assertRaises(AuditError):audit(s,UDISE,87)
    def test_grade_roll_duplicate_and_uuid(self):
        s=fixture();s['students'][1].update({k:s['students'][0][k] for k in ('grade','division','roll')})
        with self.assertRaises(AuditError):audit(s,UDISE,87)
        s=fixture();s['students'][1]['id']=s['students'][0]['id']
        with self.assertRaises(AuditError):audit(s,UDISE,87)
    def test_invalid_mark_or_orphan_marks(self):
        s=fixture();s['subject_marks'][0]['marks'][0]=100
        with self.assertRaises(AuditError):audit(s,UDISE,87)
        s=fixture();s['subject_marks'][0]['student_id']=ID(900)
        with self.assertRaises(AuditError):audit(s,UDISE,87)
    def test_wrong_school_header_or_unknown_outcome(self):
        s=fixture();s['headers'][0]['school_id']=ID(9)
        with self.assertRaises(AuditError):audit(s,UDISE,87)
        s=fixture();s['outcome_levels'][0]['levels']={'not-real-id':5}
        with self.assertRaises(AuditError):audit(s,UDISE,87)
    def test_profile_links_ledger_and_legacy(self):
        for mut in [lambda s:s['legacy_presence'].update(students=1),lambda s:s['portal_identities'][0].update(principal_user='other'),lambda s:s['membership_ledger'][0].update(amount=49)]:
            s=fixture();mut(s)
            with self.assertRaises(AuditError):audit(s,UDISE,87)
    def test_preserves_legacy_nullable_gender_and_long_roll(self):
        s=fixture();s['students'][0]['gender']=None;s['students'][0]['roll']=2147483647;r=audit(s,UDISE,87)
        self.assertEqual(r['warnings']['missing_gender_preserved'],1);self.assertEqual(r['warnings']['long_roll_preserved'],1)
    def test_duplicate_json_fields_and_single_row_wrapper(self):
        with tempfile.TemporaryDirectory() as d:
            p=Path(d)/'synthetic.json';p.write_text(json.dumps({'rows':[{'snapshot':fixture()}],'count':1}))
            self.assertEqual(audit(load(p),UDISE,87)['pat_students'],87)
            p.write_text('{"a":1,"a":2}')
            with self.assertRaises(AuditError):load(p)
if __name__=='__main__':unittest.main(verbosity=2)
