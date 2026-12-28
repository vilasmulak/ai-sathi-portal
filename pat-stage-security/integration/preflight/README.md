# Private read-only account/import preflight — no production write path

This step intentionally separates the school's claimed Firebase UID from actual account verification, school ownership and approval. A private JSON intent pins the account, expected email, UDISE, school UUID, source canonical digest, roster count and requested lifetime grant. Never commit actual intent, backup, credentials, tokens or student data to GitHub.

The source is audited against the digest and school UUID, and both exact sealed archive and minimal profile projections are rebuilt in memory. The read-only preflight checks the actual Firebase Admin Auth user by UID (same email, verified, enabled), disabled PAT switch, absent existing UID/school claim/membership, and all expected archive/projection paths. Partial, overlapping or conflicting data stop the review. The source lifetime flag never grants access automatically. Independent school ownership review and a fresh comparison of the current deployed Firestore rules remain release blockers. No write operation, payment, role assignment, rule publication, membership activation or real import is implemented in this runner.

## Test synthetic only (public CI)
```sh
cd pat-stage-security/integration/preflight
node --test preflight.test.mjs
../../node_modules/.bin/firebase emulators:exec --only auth,firestore --project demo-pat-preflight 'node --test preflight-emulator.test.mjs'
```
Six pure contract tests and one local Admin SDK + Auth/Firestore emulator test passed. The fixed demo project and loopback guards reject real cloud targets in the emulator test. Only fictional fixture data is written by test setup. The actual school intent/source was separately verified in private memory.

## Private operator instructions — do not execute on GitHub or public hosting
From a private authorized machine only, with Node, Python and the parent development dependencies installed:
```sh
cd pat-stage-security/integration/preflight
node run-private-preflight.mjs --intent /private/intent.json --snapshot /private/decrypted-backup.json --offline
```
The offline mode validates the input fingerprint and outputs only counts. Never submit credentials, OTPs, private keys or decrypted backups in a public repository. Keep decrypted input on a protected local drive and remove that working copy after review.

An approved administrator with appropriate existing read permissions and authorized local Application Default Credentials may explicitly choose the separate `--authorized-read-only` mode instead of `--offline`; it uses the fixed AI Sathi project and Admin SDK only for read commands. Do not generate a service account key or change IAM permissions merely to run the check; if credentials are unavailable, stop and use the owner's authenticated console for verification. No credential value is accepted in the command line. The output suppresses account identifiers, source rows and tokens. Do not confuse a successful preflight with permission to import. The current rules must be compared independently, and the owner must explicitly approve any later cloud write/publication. No paid plan needed for local checks.

Official references: https://firebase.google.com/docs/admin/setup/ and https://firebase.google.com/docs/auth/admin/manage-users
