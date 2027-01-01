# PAT school-scoped marks write rule rehearsal

Isolated local Firestore demo, 1 January 2027. 18/18 tests passed (12 payment &
access regressions plus six marks groups). No student records, billing, Firebase
production rules, owner pilot grants or public access were changed.

The new marks rules use the actual existing application's
`patPortalSchools/{schoolId}/students/{studentId}` and
`patPortalSchools/{schoolId}/marks_entries/{studentId}~{subject}` schema
(2026-27 assessment term 1, revision, subject, grade, marks, absence, updatedBy,
updatedAt). They require an independently verified school claim, active
membership, global read and marks gates, a verified school owner and a separate
trusted, time-limited school-specific write permit bounded by 24 hours and paid
expiry. Students and the original projection are client-immutable; marks
overlays cannot be permanently deleted. The initial public rollout would still
need separately reviewed long-term permit policy and exact current live rules.

Question maxima are extracted unchanged from the current public code for grades
2–8, Marathi, Mathematics and English, 21 combinations. The emulator seeds
trusted indexed allowed-value lists containing null and integer values 0 through
each maximum. The indexed representation avoids the Firestore expression cap
that initially denied valid writes. It validates length, allowed values, grade,
term, subject, revision and absence. Ordinary users cannot alter limits/permits.
No protected student content appears in fixtures.

Proof: all 21 grade/subject combinations saved; two schools cannot cross-access;
wrong grade, term, above max, fractional/negative marks, missing values, false
absence, stale revision and original roster edits rejected. Zero and blank are
distinct. An eight-row batch committed; after permit revocation final two rows
were denied, then saved on reauthorization without disturbing first eight.

This is not a deployable complete production rules file. The CCE/POSHAN rules
are still synthetic receipt stand-ins; merge only the narrow reciprocal UTR
predicate after latest exact-rules regression review. An actual multi-school
client gate/permit reader, administrator verification of new schools and real
bank deposits, legacy migration, and separately approved private live
marks trial remain required. Keep all production payment/public/write gates
closed until verified. Do not substitute these synthetic limit fixtures for
an approved new academic term. Test locally using `npm test`.
