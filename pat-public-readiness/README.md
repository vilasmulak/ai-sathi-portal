# PAT multi-school public-readiness rehearsal (2027-01-01)

**Emulator only. No live deployment; never replace the portal rules with this file.**
All fixtures use invented schools, pupils, identities, UDISEs and UTRs; no real
student records, payment transfers or Firebase project credentials are included.

This isolates three additional controls from the previously tested membership
model: a trusted independent school verification before requesting or approving
₹50 annual membership; blocking PAT approval when an existing CCE or PM POSHAN
verified receipt uses the same UTR (atomic rule evaluation); and trusted,
immutable grade/subject maxima to reduce rule expression complexity. Revoked
school ownership denies annual access. Owner lifetime remains free and unmodified.

## Test
From the folder, install the repository's existing staging development
dependencies, then run `npm run test:rules` and
`node --test model.test.mjs payment-offering.test.mjs`.
Only the demo project `demo-pat-stage` on localhost is allowed by the tests.
The mark-limit fixtures are the previous staging grade maxima, not a new
curriculum revision. All trusted fixtures are seeded by the emulator harness; a
future authorized backend must independently verify school control (not a claimed
UDISE, email match or UPI receipt alone).

## Blocking public release
- The actual production PAT portal uses a different, school-ID-based data model.
  The isolated rules are not a drop-in replacement; merge narrowly against the
  actual schema and validate the approved owner-only marks/report flow first.
- PAT-side cross-service UTR rejection alone is insufficient for an atomic
  **bidirectional** guarantee. The existing CCE and PM POSHAN receipt writers
  must also reject an existing PAT receipt with `existsAfter`, in the same
  verified common database and at the actual final PAT receipt collection. Do not
  modify their live code/rules without an approved narrowly tested change. No
  CCE or PM POSHAN production changes were made by this rehearsal.
- A verified school claim, immutable receipt, actual bank-deposit confirmation,
  safe new-school enrollment, and migration of legacy schools are still
  required. Never bind legacy accounts on email alone.
- Payment remains OFF, public data access remains OFF, and the legacy alternate
  access remains available. Do not collect ₹50 before a reviewed release.
- Final safety gates: current production rules and cross-service regressions,
  approved private write test, and verified payment/expiry/revocation behavior.

## Recorded test (local emulator, 2027-01-01)
- 15/15 Firestore security integration tests (including separate schools, unpaid
  denial, previous CCE/POSHAN UTR, ownership revocation and grade 7/8 marks).
- 13/13 membership/payment model tests.
- An initial rule expression-limit regression was reproduced; trusted maxima
  lookup and one-subject dispatch fixed it; full rerun passed.
