# PAT — isolated Firebase security staging

**Not a production release.** This folder is a synthetic test harness only. Do not run Firebase deploy or replace the portal's deployed rules with this file. It deliberately denies all non-stage paths and would disrupt CCE, PM POSHAN and other services if substituted for live rules. The existing PAT Hatchable app, portal login, live data, payment details and membership remain untouched. Never put real student records, backup files, credentials, service account keys or receipts in this public repository.

## Scope
- Uses verified Firebase email identity, not query-string access or a client-side flag. An immutable trusted-admin role is seeded out-of-band; an email address alone is not an administrator credential.
- Separate `patStage*` collections. Stage defaults to disabled unless trusted config explicitly enables synthetic-only mode.
- Synthetic enrollment only: UDISE matches six zeros followed by five test digits. School ownership tied to authenticated UID. One approved UID per synthetic UDISE. Multi-teacher delegation and school recovery are not implemented.
- Other schools: INR 50 per 365-day membership, manual verified receipt review, immutable 12-digit receipt/UTR claim; no payment gateway and no actual payment accepted. Active renewal adds one term to existing anchor; expired renewal starts from server approval. Maximum ten accumulated terms from a single anchor in this prototype.
- Founder/school lifetime-free membership is seeded by a trusted administrator only; no user may grant their own free plan. No real founder record has been seeded.
- Atomic admin approval creates a verified receipt, annual membership and (first approval only) school claim while updating request to approved. A verified transfer is not inferred from the UTR alone; real payment reconciliation is a later operational gate.
- Student documents are scoped to the enrolled UID and require active membership. Grade 2–8, valid subject-specific question marks including grade 8 maths and English, gender, division A–D and roll validation. Schema follows this isolated prototype, not a claim of migration completeness. Permanent deletions deliberately denied until backup/restore and confirmation are tested.
- No production config, real QR, or customer data. One student and all three subject records in one document.

## Local-only verification
With Node.js and compatible Java/Firebase CLI dependencies available, from **this directory** run:
```sh
npm install
npm test
npm run test:rules
```
The second command tests the JavaScript model without network access. The third starts a local Firestore emulator using only `demo-pat-stage`. The rule test suite verifies the emulator endpoint is loopback before initializing. Do not use a live Firebase project, deploy command, or production project alias.

Status: GitHub Actions run 52271198841 passed on the isolated branch (11 actual Firestore rules tests). First two runs exposed the 1,000-expression budget on mark writes; fixed by validating only one affected subject per write while retaining all three records. Atomic payment approval and synthetic grade 7/8 score edits passed, including rejection of invalid/combined changes. The Auth emulator full login flow later passed on run 52274032219; production authorization/deployment remains unverified.

## Release gates
1. Run every emulator case and check transaction access-call limits. Repair any rule/compiler failures. Add server-side tests for backup/restore, bulk import, all reports and permanent-deletion confirmation.
2. Retrieve and checkpoint the **current** deployed full portal rules, not an older local backup. Preserve the existing rules and merge only the reviewed PAT paths; check overlapping match blocks and test the other education services.
3. Verify the shared Firebase identity, school association, account recovery, authorization, privacy, and manual payment approval on an isolated project. Do not enable paid services without explicit owner approval. Test with synthetic data before performing any real data transfer.
4. Export the authorized Hatchable backup privately; compare student counts, marks and reports and rehearse restore/rollback. Do not copy it into GitHub or a public script.
5. Owner reviews and explicitly authorizes production rollout; retain old Hatchable system and data until acceptance. This folder does not deploy or change the main portal.

## Local authentication rehearsal
See [local/README.md](local/README.md) for the isolated shared-session portal → PAT → synthetic admin approval → logout harness. It uses only loopback Auth and Firestore emulators, five fixed synthetic identities, and no live configuration. Five UI controller tests passed against an explicit mock. The browser rendering tests passed with the mock backend; Firestore rules tests passed in a real local emulator on GitHub. Real Auth and Firestore SDK browser end-to-end passed on run 52274032219 with only fixed synthetic identities. No deployment authorized.

## Full migration preservation audit
See [migration/README.md](migration/README.md) for the read-only full school export query, source-schema validation and lossless reconciliation tool. The older regular backup is incomplete for full migration. Ten synthetic audit tests passed. Do not upload actual snapshot data or import it into the current emulator prototype.

## Restore rehearsal (UUID-preserving archive)
See [restore/README.md](restore/README.md). A sealed, access-disabled archive projection is tested offline with exact reconstruction and create-only idempotent semantics. 12 plan tests and 5 mocked adapter tests passed. Separate demo-only Firestore emulator integration passed: 96 synthetic documents created, exact read-back, retry was a no-op, and client rules denied access. No actual backup was sent to GitHub or Firebase and no cloud migration is authorized.


## GitHub Actions verification (2026-12-28)
[Passed run 52271198841](https://github.com/vilasmulak/ai-sathi-portal/actions/runs/52271198841) on commit aa146d06eea3f5b5cfef244db55345cebd2d0d4f. All 55 explicit test cases passed: 9 model, 5 UI controller, 10 migration audit, 12 restore plan, 5 adapter mock, 11 real Firestore emulator rules, 1 real restore archive rule test, 2 browser mock-backend tests; additionally, the actual restore emulator created and re-read 96 synthetic documents and refused a duplicate creation. Workflow only runs on the staging branch using a public standard runner, read-only repo permission, no secrets, artifacts, caches, production deploy or actual pupil data. Production shared Firebase identity integration, current portal rule merge, ownership reconciliation and owner authorization remain release gates.


## Real Auth + Firestore browser integration (2026-12-28)
[Passed run 52274032219](https://github.com/vilasmulak/ai-sathi-portal/actions/runs/52274032219) on commit f4b0ff188468ad0ff09a12e5344872a5fd5f76bf. All previous 55 cases plus two real local Auth/Firestore browser tests passed, total 57. The test seeds only five fictitious identities, serves the actual bundled Firebase SDK on loopback, restricts browser requests to the local UI/Auth/Firestore ports, verifies real server-side payment records, school separation, verified email protection, lifetime plan, direct PAT route, page reload/session persistence and logout, and denies access when the stage is disabled. The synthetic portal and PAT views share one same-origin Auth session. This is not an integration with the owner's deployed Firebase project or actual Hatchable login. Main branch, production account ownership, billing, and the actual encrypted student backup remain untouched.
