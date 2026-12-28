# PAT full restore — isolated preservation rehearsal
**No production import.** This new archive schema is separate from the earlier `patStage*` membership prototype and from all real portal data. It preserves the complete authorized v81 snapshot without interpreting membership or account links as real access. The private backup stays off GitHub; source code and fictional fixtures only belong in this repository.

## Preservation mapping
- `patRestoreRehearsals/{sourceSchoolUUID}`: manifest, exact original school fields, source export timestamp and canonical content hash, section counts, sealed state, `accessEnabled:false`.
- Subcollections `students`, `first_students`, `payment_requests`, `membership_ledger` use source UUIDs. `subject_marks` uses student UUID + subject, `headers` uses grade + division, `outcome_levels` and `portal_identities` use deterministic hashes of their original composite identifiers. Each document stores its exact source row; no mark conversion, no identity matching, no new expiry.
- Grade 1 roster, grades 2–8, question marks including 0/null/absence, nullable gender, full signed 32-bit positive rolls, school/class headers, outcome years/terms, original historical receipt references, precise prior expiry and membership records are preserved. A stored lifetime flag does not activate membership. Legacy-presence nonzero blocks the plan.
- Every path, relationship and value is reconstructed, validated and compared with the canonical source. Repeating the same backup is a no-op in the local model; changed/partial destination or unexpected documents block restore. Never overwrite, delete, or merge conflicting records. The first demo is bounded to 400 documents and 5 MB encoded JSON, with conservative per-document limits. Larger backups stop, awaiting a tested chunked staging protocol.

## Offline tests and private check
Run from this directory:
```sh
python -B -m unittest -v test_plan.py
node --test store.test.mjs
```
12 Python plan/reconstruction tests and 5 JS create-only adapter-contract tests passed, using synthetic data and a mock store only. An authorized encrypted school backup may also be checked **locally in memory**; only aggregate results are returned, never the rows or password. If the owner decrypts a private snapshot on their own computer, use:
```sh
python -B plan.py --private-preview /private/location/snapshot.json --expected-udise YOUR_11_DIGIT_UDISE --expected-count VERIFIED_COUNT
```
This validates the source, constructs an in-memory document store, reconstructs the snapshot, verifies the canonical hash and checks a duplicate no-op. It does not persist/import anything, accept credentials or talk to Firebase. Keep decrypted snapshot on a protected local drive only.

## Real emulator rehearsal — synthetic only
With dependencies installed in parent `pat-stage-security` and a compatible Java runtime:
```sh
npm run restore:emulator
```
This starts an independent Firestore emulator on `127.0.0.1:8082`, project `demo-pat-restore`. `run-emulator.mjs` refuses other addresses, real project configurations, data-file arguments or real school backups. It generates the fixed synthetic plan from Python at runtime, uses Admin SDK `batch.create` for all documents in **one** atomic batch, reads back all collections, then retries to check idempotency. It never uses set/overwrite, update or delete. The separate emulator client rules deny all client reads and writes, even for a claimed admin role. The rules test enforces this as a separate test. Explicitly **never deploy** the deny-all rules to the live portal. No production cloud project is used.
Actual Firebase Emulator integration passed on GitHub Actions run 52271198841: 96 synthetic source documents created, exact read-back, repeat returned already_restored, and authenticated/anonymous/claimed-admin client reads and writes were denied. No real backup was uploaded.

## Before moving real data
1. Run the full local emulator test and inspect read-back, including failures and interrupted batches.
2. Design and test the live school UUID ownership mapping and security model, grade 1 and grade 2–8 reports, deleted learner recovery, exact calendar-year renewal, verified membership and access transitions. Never authorize the customer simply from a backup's history.
3. Independently verify source school ownership and the latest complete backup and count, and obtain owner approval for any actual upload or production launch. Keep source project live, encrypted backup offline, and rollback plan. The public portal's current main branch, DNS, login, PM POSHAN and CCE are untouched.
