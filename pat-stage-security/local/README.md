# Local shared-login and membership rehearsal
**Not a live portal or a deployment.** Five synthetic identities, an isolated Firebase Authentication emulator, an isolated Firestore emulator and a local test page. No real email, OTP, school, payment or student data is accepted.

## Running (owner's development computer)
From the parent `pat-stage-security` folder with Node.js and compatible Java installed:
1. `npm install`
2. Terminal 1: `npm run local:emulators`. Auth on loopback port 9099 and Firestore on 8080. The Firebase project is always `demo-pat-stage` (not the live AI Sathi project). Never substitute a real project.
3. Terminal 2: set both emulator environment variables, then seed synthetic users.

   Windows PowerShell:
   ```powershell
   $env:FIREBASE_AUTH_EMULATOR_HOST="127.0.0.1:9099"
   $env:FIRESTORE_EMULATOR_HOST="127.0.0.1:8080"
   npm run local:seed
   ```

   Linux/macOS:
   ```sh
   FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099 FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 npm run local:seed
   ```

4. Terminal 3: `npm run local:serve`. Open exactly `http://127.0.0.1:4173/`. The HTTP server only binds loopback, bundles the installed Firebase SDK, serves two allowlisted routes, and restricts outbound browser connections to the emulators. Do not publish this page.
5. Choose synthetic school A → PAT → register → request 12-digit synthetic UTR `000000000001`. Logout. School B → register → request `000000000002`. Logout. Reviewer → PAT → approve A and decline B. Logout → A shows active annual membership, B denied/not active. Lifetime test account shows no payment option. Unverified account cannot enter PAT. Logout returns to synthetic portal and clears the session.

The UI uses one Auth instance and session persistence across the portal and PAT views (same origin/tab). The adapter verifies the current fixture UID, email and verification, consults stage config, and loads only the account's enrollment, membership and payment. Admin role is read from a trusted seeded role document. On failed reads the UI clears previous school information. It is **not** yet a test of the owner's real Firebase identity or existing portal population.

## Testing
- `npm test` — 9 membership model tests, run and passed.
- `npm run test:ui` — 5 synthetic UI controller tests using a minimal DOM and an explicit mock backend, run and passed. This is not browser rendering and not a rules test.
- `npm run test:rules` — 11 Firestore rule scenarios, passed in the actual local emulator on GitHub Actions run 52271198841.
- `npx playwright install chromium` then `npm run test:browser` — two browser scenarios using the **mock** backend, not the real emulator. Both browser scenarios passed on GitHub Actions run 52271198841.
- `npm run test:auth-e2e` — real local Auth and Firestore emulators + actual bundled SDK in Chrome. Both end-to-end tests passed in GitHub Actions [run 52274032219](https://github.com/vilasmulak/ai-sathi-portal/actions/runs/52274032219). Tests assert actual emulator payment/membership documents, independent schools, page reload, lifetime status, disabled-stage fail-closed, unverified account denial, fresh browser-context isolation and logout. Only loopback traffic permitted. This is still a synthetic portal, not a test against the deployed AI Sathi Auth project.

The prototype requires review/real compiler and emulator tests before any production merging. The current production Firebase rules, real account associations, data and Hatchable system were not modified. The new local harness is not linked from the live education page. No plan or billing was activated. Do not migrate private data to GitHub.
