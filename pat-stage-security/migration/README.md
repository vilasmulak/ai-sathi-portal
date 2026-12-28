# PAT v81 — full preservation audit (no import or production writes)

## Why the existing Backup is not a complete migration
The v81 `customer-backup.js` exports grade 2–8 pupils and their three subjects, report headers and school name/UDISE as `pat-school-backup-v1`. It does **not** export the stable school/student UUIDs, first-grade outcome roster, outcome-level records, payment requests, membership ledger or portal identity links. Its restore handler accepts optional outcomes, but the backup export does not supply them. The backup is fine for its limited purpose; never label it a complete migration snapshot. The source has separate legacy tables too.

The accompanying `export-full-school.sql` is a single read-only SELECT scoped to a **verified owner's school UDISE parameter**. It preserves all current customer-schema rows and their exact UUIDs, timestamps, grade/roll/gender values, parent references and membership history. It also reports legacy-table counts; if nonzero, the validator stops and the legacy data needs its own private export. Do not make a cross-school bulk export. Re-check the current live schema before any actual export: the SELECT uses the known v81 table columns and `to_jsonb` to avoid omissions. Its result is private. A real snapshot must never be exported into this repository or public website.

The live schema and SELECT were checked without retrieving actual pupil rows (non-matching parameter returned zero records). A separate read-only aggregate-count reconciliation of the owner's school confirmed its roster and schema. Actual full private export and restore rehearsal have not been done in this folder.

## Offline validation
Python 3 standard library only; no Firebase credentials, database connection, network or filesystem writes (except Python bytecode cache if enabled). Keep the private snapshot outside the Git checkout on a protected local drive.

```sh
python -B -m unittest -v test_audit.py
python -B audit.py /private/location/snapshot.json --expected-udise YOUR_11_DIGIT_UDISE --expected-count VERIFIED_COUNT
python -B audit.py /private/location/snapshot.json --expected-udise YOUR_11_DIGIT_UDISE --expected-count VERIFIED_COUNT --compare /private/location/reconciled.json
```

The placeholders refer to actual source values which the owner verifies at the export time; do not assume an old count. Output contains only aggregate counts, safe validation errors and a canonical SHA-256 digest. Do not share actual snapshot, hashes or small-class aggregate results publicly. Comparison accepts reorderings and changed export timestamps but rejects any actual record, field, relationship, or value change. The validator does not overwrite/import a backup, create document records, grant membership or send data anywhere. Ten synthetic unit tests passed, including 87 fictitious students, grade 8 marks, grade 1 outcomes, duplicate keys, missing data, out-of-range marks, incorrect schools, legacy data and lossless reconciliation. All 21 subject-grade configs match v81's restore source. These do not prove an actual export or an actual restore succeeded.

## Critical target-schema release gates
The existing isolated `patStage*` emulator prototype is **not compatible with full migration** yet. Do not import this export into those collections.
- Use stable source school UUID and student UUID, not grade/division/roll as permanent ID, and a verified user-to-school mapping. Don't trust a UDISE or entered email as ownership proof. Real identity-link mappings must be administrator-reconciled.
- Preserve legacy nullable gender and 10-digit permissible integer roll values until reviewed. Preserve absent flags and exact mark arrays (including nulls, zeros and pending records); don't silently normalize marks.
- Store grade 1 outcome-only pupils, outcomes across years/terms, report headers, and catalog IDs; retain existing grade 2–8 PAT reporting configuration.
- Preserve exact prior approved-until timestamp, original payment request references, ledger, and lifetime status. Source renewal is one calendar year, not simply 365 days. ₹50 annual price stays unchanged. A historical reference need not be a fresh 12-digit UTR. Never grant or extend membership merely because a file claims it; independently verify against trusted source data.
- Final target rules need account isolation, read/write authorization, and backup/restore and rollback tests. Verify all current rules and existing AI Sathi services before any live merge.
- Perform a protected owner-authorized complete private export, compare totals and content hashes locally, validate first with synthetic data in the isolated emulator, then review real-data rehearsal and deployment separately. No production database writes, cutover, billing change, or source-project deletion during this work.

## Private data boundary
Never commit `snapshot.json`, actual student names/marks, UDISE-linked data, membership history, credentials, account identifiers or payment references. Public repository contains only the SQL, validation code, source-derived non-personal assessment schema, and fictitious fixtures. The SQL does not include any real UDISE.
