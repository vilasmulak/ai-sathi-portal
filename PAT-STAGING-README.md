# PAT Portal — independent staging branch
Source only · public repository safe subset · synthetic demo only

- Uses the existing AI साथी Firebase Authentication session and only attempts to read the authenticated account's own schools/{uid} profile. No Firebase configuration copied into this new file; existing published cce-config.js is used. No additional login provider, billing, rules, database, QR, payment approval, or school membership changes.
- Education card points to existing Hatchable production PAT and independently links to a synthetic PAT preview. Exact safe return path is added to login on this branch only.
- Demo functionality: all 7 grades, 21 subjects/grade configurations, roster preview/import/drop/marks, XLSX export/print. Demo exists only in memory.
- Firebase rules and production membership/payment/roster writes are not connected or deployed. Never put real student data, backup, tokens, credentials or payment proofs in this public branch.
- No main merge. Test Google/Firebase email-verified sessions, owner profile path, denied sign-in, guest and second-school isolation; test on isolated authorized hosting before releasing to users.
- Production gate: reconcile original PAT data and stable IDs; confirm verified ownership, ₹50 annual admin approval, lifetime own school, UTR uniqueness, school isolation, security-rule emulator and actual browser tests; get separate owner approval to deploy/publish.
