# Read-only PAT school projection — preparation only

The existing full-school archive stays sealed and separate. The planner validates each source row through the existing v81 audit, then creates a separate minimal, bounded projection with stable school/student UUIDs. It preserves roster, grade/division/roll, gender including null, all source marks (including zero/null/absence), first-grade rows, subject marks and outcomes, and report headers. Teacher/centre/date remain in the initial report projection; header contact numbers and all payment, receipt, ledger, account-link and source owner fields remain only in the private sealed backup. No membership is inferred from a historic flag.

The root is `state:prepared`; no UID, binding, clubbed membership or enabled configuration. Projection creation is separate from independently verified owner binding. The plan refuses mismatched UDISE/count, unknown fields, duplicates, partial destination, and conflicting retries. The private preview works in memory with no Firebase or disk output or real student names in logs. Output is aggregates only. The assessment schema supplies oral/written/overall calculations, with missing/partial marks never converted to 0 or fabricated.

## Isolated tests (synthetic only)
```sh
cd pat-stage-security/integration/projection
python -B -m unittest -v test_projection.py
cd ..
../node_modules/.bin/firebase emulators:exec --only firestore --project demo-pat-review 'node --test projection/projection-emulator.test.mjs'
```
The emulator fixture generator accepts no real input. The synthetic helper requires the fixed demo project, loopback host, fictional UDISE and synthetic UID. It uses a transaction for create-only projection checks and an independent synthetic ownership review to test one UID/UDISE claim, explicit membership, and separate activation switch. It is **not production identity verification or a production admin tool**. The candidate reader uses the shared Auth user and server-only reads; it reconciles counts and rechecks access after the load, never returns partial results, and has no write methods. Invalidation and immediate clearing of UI state on auth change are required. The real reader is not linked to the publicly accessible PAT app.

Local test result: 9 projection tests and 7 real Firestore emulator tests, using the full private merged rules and fictional records. The actual authorized school export was separately reconciled in memory; no real data sent to GitHub or the emulator and no real import, member grant or publication. Public CI uses the isolated rule fragment and synthetic fixtures only.

Still required: verify live portal UID and school ownership with the school owner, build independently authorized create-only admin harness and payment/write rules, review latest source backup and current live rules again, test private read-only pilot, and obtain explicit approval for every production deploy/import. Use existing `users/{uid}` for optional profile display, not `schools/{uid}` (uncovered in the reviewed baseline); the PAT binding must remain independent.
