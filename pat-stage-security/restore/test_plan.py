import unittest,copy,sys,pathlib
from plan import build_plan,reconstruct,restore_memory,preview,AuditError,MAX_DOCS,canonical,synthetic_plan
from test_audit import fixture,UDISE,ID
class RestoreTests(unittest.TestCase):
    def setUp(self):self.s=fixture();self.p=build_plan(self.s,UDISE,87)
    def test_87_students_all_sections_exact_roundtrip(self):
        r=preview(self.s,UDISE,87);self.assertTrue(r['school_data_equal']);self.assertEqual(r['students'],87);self.assertEqual(r['documents'],96);self.assertEqual(r['first_grade_students'],1);self.assertEqual(r['outcome_records'],1);self.assertFalse(r['access_enabled']);self.assertEqual(r['real_database_writes'],0)
    def test_stable_uuid_document_paths(self):
        self.assertIn(self.p['root']+'/students/'+self.s['students'][0]['id'],self.p['documents'])
        result=reconstruct(self.p,UDISE,87);self.assertEqual(canonical(result),canonical(self.s))
    def test_retry_is_no_op_even_if_export_timestamp_changes(self):
        db={};self.assertEqual(restore_memory(db,self.p,UDISE,87),'created');before=copy.deepcopy(db)
        s=copy.deepcopy(self.s);s['exported_at']='2026-12-28T00:00:00Z';self.assertEqual(restore_memory(db,build_plan(s,UDISE,87),UDISE,87),'already_restored');self.assertEqual(db,before)
    def test_changed_backup_cannot_overwrite(self):
        db={};restore_memory(db,self.p,UDISE,87);before=copy.deepcopy(db)
        s=copy.deepcopy(self.s);s['students'][0]['name']='Changed synthetic'
        with self.assertRaises(AuditError):restore_memory(db,build_plan(s,UDISE,87),UDISE,87)
        self.assertEqual(db,before)
    def test_partial_destination_and_extra_paths_rejected(self):
        for edit in [lambda d:d.pop(next(k for k in d if '/students/' in k)),lambda d:d.update({self.p['root']+'/unknown/a':{'source':{}}})]:
            db=copy.deepcopy(self.p['documents']);edit(db);before=copy.deepcopy(db)
            with self.assertRaises(AuditError):restore_memory(db,self.p,UDISE,87)
            self.assertEqual(db,before)
    def test_injected_failure_is_atomic(self):
        db={'unrelated/doc':{'unchanged':True}};old=copy.deepcopy(db)
        with self.assertRaises(AuditError):restore_memory(db,self.p,UDISE,87,True)
        self.assertEqual(db,old)
    def test_two_schools_cannot_cross_overwrite(self):
        db={};restore_memory(db,self.p,UDISE,87);a=copy.deepcopy(db)
        b=copy.deepcopy(self.s);b['school']['id']=ID(900);b['school']['udise']='00000000008'
        for key in ('students','headers','first_students','outcome_levels','payment_requests','membership_ledger'):
            for r in b[key]:r['school_id']=b['school']['id']
        plan=build_plan(b,'00000000008',87);restore_memory(db,plan,'00000000008',87)
        self.assertEqual({k:db[k] for k in a},a);self.assertEqual(len(db),len(a)*2)
    def test_no_access_granted_by_archived_membership(self):
        p=copy.deepcopy(self.p);p['documents'][p['root']]['accessEnabled']=True
        with self.assertRaises(AuditError):reconstruct(p,UDISE,87)
    def test_mark_and_outcome_tamper_detected(self):
        for section in ('subject_marks','outcome_levels'):
            p=copy.deepcopy(self.p);key=next(k for k in p['documents'] if '/'+section+'/' in k)
            del p['documents'][key]
            with self.assertRaises(AuditError):reconstruct(p,UDISE,87)
    def test_large_batch_refuses_without_partial_write(self):
        with self.assertRaisesRegex(AuditError,'document limit'):build_plan(fixture(MAX_DOCS),UDISE,MAX_DOCS)
    def test_long_roll_and_nullable_gender_preserved(self):
        s=copy.deepcopy(self.s);s['students'][0]['roll']=2147483647;s['students'][0]['gender']=None
        r=reconstruct(build_plan(s,UDISE,87),UDISE,87)
        self.assertEqual(canonical(r),canonical(s))
    def test_synthetic_plan_contains_no_real_data(self):
        p=synthetic_plan();self.assertEqual(p['documents'][p['root']]['sourceSchool']['udise'],UDISE)
if __name__=='__main__':unittest.main(verbosity=2)
