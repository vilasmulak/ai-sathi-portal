# PAT owner-only pilot · source branch only

This branch is based on the current production main but has NOT been merged, deployed or enabled. The PAT card retains its original Hatchable link. The new route uses the existing Firebase Authentication session, reads only server-verified projections, checks an owner-specific temporary pilot document, requires lifetime membership, and rejects any enabled public configuration. There are no student, membership, payment, configuration, or rules writes in the frontend. No student data, backup, account ID, secret, or pilot permit is included.

The separate private Firestore rule candidate was tested on a local emulator with fictional students: 21/21 tests passed (the existing CCE/POSHAN regression suite and owner-only tests). UI state, report logic, and XLSX structure were tested against fictional data. Actual browser rendering / print-to-PDF and real-account access have not yet been verified. Production activation needs separate authorization; public PAT remains closed. No paid service should be activated.

Do not merge or publish this branch until explicitly authorized. The old PAT app, CCE, and nutrition service stay unchanged.