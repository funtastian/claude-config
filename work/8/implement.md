# Implement #8
## Summary
Added the PO role (`roles/po/`): agent with modes slice, triage and bootstrap, ready checklist, ref files, and two tested node scripts (`scan.js`, `backlog.js`). Registered it in plugin.json and wired the SM skill (step 0 bootstrap, step 1a slice and triage).
## Behaviors
- backlog.js keeps open items with indented body, skips checked ones (AC3) → backlog.test.js (3 tests) (red → green)
- scan.js finds 51 MB file and token file, exits 1; clean folder exits 0; gitignored skipped; .env; non-git walk (AC2) → scan.test.js (6 tests) (red → green)
- plugin lists po; agent frontmatter, modes, checklist, bootstrap order, return block (AC1, AC4) → structure.test.js po tests (red → green)
- SM routes bootstrap, slice, triage (AC5) → structure.test.js "SM dispatches the PO" (red → green)
- Attribution and ref size → structure.test.js
## Verification
node --test roles/ (run from repo root equivalent: `node --test .` in roles/) → 67 passed, 0 failed
## Deviations
none. Token-shaped test strings are built by concatenation at runtime; the 51 MB file is sparse (truncate) in a temp dir, removed after.
## Out of scope
- AC6 (live bootstrap and slice check) is the SM's after merge; no repos or issues created.
- plugin version not bumped.
