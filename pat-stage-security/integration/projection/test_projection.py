import copy,json,unittest
from projection import project,validate,preview,restore_private_memory,totals,AuditError
from test_audit import fixture,UDISE,ID,SUBJECTS
class TestProjection(unittest.TestCase):
    def setUp(self):
        self.s=fixture();self.p=project(self.s,UDISE,87);self.root=self.p['root']
    def test_exact_sanitized_projection(self):
        self.assertEqual(self.p['documents'][self.root]['counts'],{'students':87,'first_students':1,'subject_marks':2,'headers':1,'outcome_levels':1})
        for r in self.s['students']:
            row=self.p['documents'][self.root+'/students/'+r['id']]
            self.assertEqual(row,{'id':r['id'],'grade':r['grade'],'division':r['division'],'roll':r['roll'],'name':r['name'],'gender':r['gender'],'marathi':{'marks':r['marks'],'absent':r['absent']}})
        self.assertEqual(self.p['documents'][self.root]['state'],'prepared');self.assertNotIn('ownerUid',self.p['documents'][self.root])
    def test_financial_identity_exclusion(self):
        x=json.dumps(self.p);self.assertNotIn('SYNTHETIC-PREVIOUS-REF',x);self.assertNotIn('synthetic-firebase-uid',x);self.assertNotIn('synthetic-principal',x)
        for path in self.p['documents']:self.assertNotIn('/payment_requests/',path);self.assertNotIn('/membership_ledger/',path);self.assertNotIn('/portal_identities/',path)
        self.assertNotIn('approved_until',x)
    def test_contact_mobile_archive_only(self):
        self.s['headers'][0]['details']['mobile']='0000000000';r=preview(self.s,UDISE,87)
        self.assertTrue(r['archive_exact']);self.assertEqual(r['header_contact_numbers_excluded'],1)
        p=project(self.s,UDISE,87);self.assertNotIn('mobile',p['documents'][self.root+'/headers/8~A']['details'])
    def test_preserve_exact_marks_absence_null_and_gender(self):
        r=self.s['students'][0];r['gender']=None;r['absent']=True;r['marks']=[0]*len(SUBJECTS['marathi'][str(r['grade'])]['maxima'])
        p=project(self.s,UDISE,87);v=p['documents'][self.root+'/students/'+r['id']]
        self.assertIsNone(v['gender']);self.assertEqual(v['marathi'],{'marks':r['marks'],'absent':True})
        self.assertEqual(totals(r['marks'],True,r['grade'],'marathi')['total'],None)
        self.assertEqual(totals([0]*len(r['marks']),False,r['grade'],'marathi')['total'],0)
    def test_8th_math_english_oral_written(self):
        for sub in ('math','eng','marathi'):
            cfg=SUBJECTS[sub]['8'];m=cfg['maxima']
            v=totals(m,False,8,sub);self.assertEqual(v['total'],sum(m));self.assertEqual(v['oral'],sum(m[:cfg['oralCount']]));self.assertEqual(v['written'],sum(m[cfg['oralCount']:]))
            self.assertIsNone(totals([None]+m[1:],False,8,sub)['total'])
    def test_wrong_udise_count_unknown_field_or_duplicate(self):
        for school,count in [('00000000008',87),(UDISE,86)]:
            with self.assertRaises(AuditError):project(self.s,school,count)
        q=copy.deepcopy(self.s);q['students'][0]['unexpected']='x'
        with self.assertRaises(AuditError):project(q,UDISE,87)
        q=copy.deepcopy(self.s);q['students'][1]['id']=q['students'][0]['id']
        with self.assertRaises(AuditError):project(q,UDISE,87)
    def test_tampered_or_foreign_projection_denied(self):
        q=copy.deepcopy(self.p);q['documents'][self.root]['ownerUid']='synthetic-evil'
        with self.assertRaises(AuditError):validate(q,self.s,UDISE,87)
        q=copy.deepcopy(self.p);q['documents']['users/synthetic-x']={}
        with self.assertRaises(AuditError):validate(q,self.s,UDISE,87)
    def test_create_only_repeat_partial_and_failure_rollback(self):
        store={'unrelated/source':{'value':1}}
        with self.assertRaises(AuditError):restore_private_memory(store,self.p,self.s,UDISE,87,True)
        self.assertEqual(store,{'unrelated/source':{'value':1}})
        self.assertEqual(restore_private_memory(store,self.p,self.s,UDISE,87),'prepared')
        self.assertEqual(restore_private_memory(store,self.p,self.s,UDISE,87),'already_prepared')
        del store[next(k for k in store if k.startswith(self.root+'/students/'))];before=copy.deepcopy(store)
        with self.assertRaises(AuditError):restore_private_memory(store,self.p,self.s,UDISE,87)
        self.assertEqual(store,before)
    def test_report_87_rows_no_imputed_marks(self):
        r=preview(self.s,UDISE,87)
        self.assertEqual(sum(r['grade_counts'].values()),87);self.assertEqual(sum(r['gender_counts'].values()),87)
        self.assertEqual(r['subject_record_states']['marathi_partial'],1);self.assertEqual(r['subject_record_states']['math_complete'],1)
        self.assertFalse(r['owner_binding_created']);self.assertEqual(r['real_database_writes'],0)
if __name__=='__main__':unittest.main(verbosity=2)
