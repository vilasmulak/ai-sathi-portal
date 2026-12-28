-- READ ONLY, SINGLE SCHOOL. Bind the verified school UDISE as $1.
-- Result contains private pupil/admin/financial data. Do not execute in public CI
-- or paste results into GitHub, messages or logs. Use an authorized private export.
-- Never run INSERT/UPDATE/DELETE or use a real snapshot as public staging data.
SELECT jsonb_build_object(
 'format','pat-full-school-export-v1',
 'exported_at',now(),
 'school',to_jsonb(s),
 'students',COALESCE((SELECT jsonb_agg(to_jsonb(t) ORDER BY t.grade,t.division,t.roll) FROM pat_customer_students t WHERE t.school_id=s.id),'[]'::jsonb),
 'subject_marks',COALESCE((SELECT jsonb_agg(to_jsonb(m) ORDER BY m.student_id,m.subject) FROM pat_customer_subject_marks m JOIN pat_customer_students t ON t.id=m.student_id WHERE t.school_id=s.id),'[]'::jsonb),
 'headers',COALESCE((SELECT jsonb_agg(to_jsonb(h) ORDER BY h.grade,h.division) FROM pat_report_headers h WHERE h.school_id=s.id),'[]'::jsonb),
 'first_students',COALESCE((SELECT jsonb_agg(to_jsonb(t) ORDER BY t.division,t.roll) FROM pat_outcome_first_students t WHERE t.school_id=s.id),'[]'::jsonb),
 'outcome_levels',COALESCE((SELECT jsonb_agg(to_jsonb(o) ORDER BY o.student_id,o.academic_year,o.subject,o.term) FROM pat_outcome_levels o WHERE o.school_id=s.id),'[]'::jsonb),
 'payment_requests',COALESCE((SELECT jsonb_agg(to_jsonb(p) ORDER BY p.created_at,p.id) FROM pat_payment_requests p WHERE p.school_id=s.id),'[]'::jsonb),
 'membership_ledger',COALESCE((SELECT jsonb_agg(to_jsonb(l) ORDER BY l.approved_at,l.id) FROM pat_membership_ledger l WHERE l.school_id=s.id),'[]'::jsonb),
 'portal_identities',COALESCE((SELECT jsonb_agg(to_jsonb(i) ORDER BY i.firebase_uid) FROM pat_portal_identity i WHERE i.principal_user=s.principal_user),'[]'::jsonb),
 'legacy_presence',jsonb_build_object(
  'schools',(SELECT count(*) FROM pat_schools ls WHERE ls.udise=s.udise),
  'students',(SELECT count(*) FROM pat_students lt JOIN pat_schools ls ON ls.owner=lt.owner WHERE ls.udise=s.udise),
  'profiles',(SELECT count(*) FROM pat_profiles lp JOIN pat_schools ls ON ls.owner=lp.owner WHERE ls.udise=s.udise))
) AS snapshot
FROM pat_customer_schools s WHERE s.udise=$1
