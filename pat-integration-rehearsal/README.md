# PAT school-ID integration and reciprocal receipt lock: isolated emulator draft

2027-01-01, local Firestore demo project only. 12/12 integration tests passed.
No production deployment, real payment, real students, or cloud rules updates.

This draft uses the portal's existing school-ID paths (`patPortalBindings`,
`patPortalSchoolClaims`, `patPortalSchools`, `patPortalMemberships`) and the
proposed `patPortalPaymentRequests`, `patPortalVerifiedPayments` collections.
School owner, binding and immutable verified UDISE claim must agree. Unpaid,
expired, disabled or mismatched school access fails closed. A receipt, request
review and annual membership are committed together; lifetime membership is
not chargeable or replaceable. New enrollment is still a trusted verification
operation, not an automatic client claim. No actual bank deposit is inferred
from a UTR; the demo reviewer simulates manual bank verification.

The two legacy receipt paths are deliberate *synthetic stand-ins*, not full
copies of the live CCE/POSHAN rules. For a future reviewed merge, preserve each
existing rule in its entirety and add the specific reciprocal predicate:
`!existsAfter(/databases/$(database)/documents/patPortalVerifiedPayments/$(utr))`
to its verified receipt creation grant. PAT reciprocally checks both legacy
receipt paths. Test every existing CCE/POSHAN behavior against the latest exact
rules before changing anything, including any other overlapping grants.
No production release or rule merge has been authorized by this rehearsal.

Tests cover six directional receipt re-use combinations, same-commit duplicate
rejection, a concurrent cross-service race (exactly one approval), separate
valid receipts, ownership isolation, lifetime access, payment disabled and
revoked school claim. Initial annual expiry is bounded by server time (365 days,
up to 5 minutes conservatively shorter to account for client clock). Before
live release, a trusted activation path must use server-confirmed expiry and
actual bank-receipt verification. Existing private marks_entries writes remain
closed; this is an access/receipt candidate, not a replacement for the pilot
or an approved multi-school marks writer. Preserve old member access and
existing data; grant private write access only with a separately approved test.

Run with installed demo dependencies: `npm test`. The harness rejects any
non-local emulator host.
