# Existing PAT account verification — staging only

This branch is NOT a release. Production remains unchanged and PAT public access, registration, payments and pupil-data routes stay closed. The page adds no Firestore writes and no embedded personal data.

The Hatchable backend draft separates PORTAL_LINK_ENABLED and PORTAL_DATA_ENABLED; both default false. Existing OTP proof and verified Firebase email/UID must match, with one-to-one server binding. The status endpoint must keep enrollmentOpen=false and expose only membership status. No customer should be created automatically, no approval date or fee changed, and no student information fetched.

## Activation gates (do not skip)
1. Confirm the owner approves **existing-member linking only**, and resolve the Hatchable private visibility wall without exposing the existing app/data publicly. Do not open project visibility merely to bypass the wall.
2. Verify real owner Firebase login and existing PAT OTP (same verified email) using the owner's session. Never collect password or token in chat.
3. Run wrong-email, no-token, expired/revoked-token, duplicate binding and unrelated-school tests on test identities only. Verify the snapshot of existing member/school/student/ledger counts.
4. Keep PORTAL_DATA_ENABLED=false. No new signup, payment, Firestore rule changes, migration of student records or membership grants.
5. Only after an authorized real-account test may a separately approved release add the existing-member check link to the live education page. Keep owner-only PAT pilot unchanged.

Run: node --test pat-existing-link.test.mjs
