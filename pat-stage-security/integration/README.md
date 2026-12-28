# PAT portal integration contract — disabled, not deployed (2026-12-28)

Main source audit (pinned to main commit ff09086c51189effd6e881bf7f4be77204f7a729):
- `signup.html` creates the account and `users/{uid}` profile; `education-hub.mjs` reads that profile and the portal shares Firebase Auth. `school-profile.html` writes `schools/{uid}`; both profiles are display/registration inputs, not PAT entitlement or proof of UDISE ownership.
- `education-hub.mjs` handles existing CCE and PM POSHAN subscriptions/requests/admin records independently. Keep the exact CCE/POSHAN paths, existing login, domain and fee policies unchanged. Never use CCE/POSHAN admin or subscription fields to authorize PAT.
- The live rules are not stored at the main repository root. A dated partial rules backup is not authoritative. No production SDK request, rule change, real account linking or imported school data was made.

## Proposed read-only cutover contract (review only)
All initial records are administrator-provisioned via a later, explicitly approved trusted migration. No client can create, update or delete these records under the fragment. No identity matching by email, self-entered UDISE or profile alone. Independently verify UID, school ownership and source UUID; enforce unique UDISE and one designated owner per UUID in a trusted admin transaction before binding. Credentials, real pupil data, email addresses, receipt identifiers and backup keys remain off this public repository.

| Path | Trusted fields | Purpose |
| --- | --- | --- |
| patPortalConfig/current | enabled=false, mode=read-only | Default closed; owner-approved activation only |
| patPortalBindings/{uid} | uid, schoolId, udise, state=verified | Verified association with original stable school UUID |
| patPortalSchools/{schoolId} | schoolId, ownerUid, udise, state=ready | Distinct, school-bound projection |
| patPortalMemberships/{schoolId} | schoolId, status, kind, amountINR, startsAt, expiresAt | ₹50 annual or independently approved ₹0 lifetime; expiry set by trusted admin, evaluated by server time |
| patPortalSchools/{schoolId}/{section}/{rowId} | sanitized projected fields | Student/class/report records only; no billing, payment or raw identity history |

The restore archive is not this projection. Its raw source is sealed, with no client read; derive and reconcile separate minimal projections only after data audit and authorization. No live writes, payment collection, deletion, automated approval, backend deployment or public launch. The annual period uses actual trusted start/end timestamps; exact calendar-year expiry, renewal and duplicate UTR checking must be enforced in the future trusted approval implementation. Lifetime is an independently verified grant for the owner's designated school; a backup flag alone does not grant access.

`portal-access.mjs` is an injected modular SDK reader for the same existing portal Auth user: verified email, then own binding, trusted school, membership, with stale-session invalidation and server-only reads. UI checks are presentation only; the Firestore fragment applies server-time access enforcement. Call invalidate() on auth changes, clear rendered PAT content immediately, and never display cached private content after logout or denial. No module is connected to the live main page. Real projection/portal UI integration and editing are awaiting approval and verification.

## Test
`node --test integration/portal-access.test.mjs` (from parent): no service calls. For isolated rules: `cd integration && ../node_modules/.bin/firebase emulators:exec --only firestore --project demo-pat-integration 'node --test portal-rules.test.mjs'`. Test data is synthetic; the test loads the fragment in an isolated wrapper. All currently unmentioned paths in that wrapper are denied: this is not the current live portal ruleset and must not replace it.

## Release blocker and exact next action
Obtain the FULL current Firestore rules from the owner's authenticated Firebase Console > Firestore Database > Rules. Do not send service-account keys, passwords, OTPs, tokens or student data. Review the existing exact and wildcard matches, functions, auth checks and current CCE/PM POSHAN behavior. Firebase combines overlapping allow clauses with OR, so a broad existing permission can bypass a new restrictive fragment. Do not blindly append it. Build a candidate preserving existing rules; test permitted and denied operations for every existing service, plus PAT isolation, client write denial, and raw archive denial. Only then ask for separate explicit approval to use the candidate and later migrate data. Roll back to an exact new backup of the deployed rules if any regression occurs; retain old Hatchable and encrypted school backup. The source and test branch are NOT a production deployment.

Official reference: https://firebase.google.com/docs/rules/rules-behavior#overlapping_match_statements
