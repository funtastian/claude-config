# Implement #8
## Summary
Added the PO role (`roles/po/`): agent with modes slice, triage and bootstrap, ready checklist, ref files, tested node scripts (`scan.js`, `backlog.js`), registered in plugin.json and wired into the SM skill. Round 2 fixed the three review findings.
## Behaviors
- backlog.js keeps open items, skips checked ones → backlog.test.js (red → green)
- scan.js: 51 MB file, token file, .env, gitignore, non-git walk → scan.test.js (red → green)
- scan.js also scans all blobs reachable from any ref → scan.test.js "committed once and removed later", "clean repo with history is silent" (red → green)
- plugin lists po; agent frontmatter, modes, checklist, bootstrap order → structure.test.js
- SM routes bootstrap, slice, triage, epic by number (step 1) and epic filed first (step 1a) → structure.test.js
## Verification
node --test → 86 passed, 0 failed
## Deviations
none. Token-shaped test strings are built at runtime; the 51 MB files are sparse temp files.
## Review round 2
- Important 1 (history not scanned) → fixed: `scanHistory` in scan.js (rev-list --objects --all, cat-file), findings as `<path>@<sha>`; agent step 2 documents it; tests added.
- Important 2 (secret shapes) → fixed: `sk-proj-`/`sk-svcacct-`/`sk-ant-` keys, `_`-prefixed names, quoted JSON keys; unit test per shape, built at runtime. `token` not added (too noisy).
- Important 3 (epic route) → fixed: step 1 routes `epic` issues to slice; step 1a files the parent with `epic` first, then slices; structure test asserts both.
- Minor private-check → fixed (blocked, never push, no fallback). Minor test literal → fixed. Minor triage wording → fixed. Minor sk-ant/github_pat unit cases → fixed. Large text files (5-50 MB) unscanned → not done (spec'd limit).
## Review round 3
- Important (one process per blob) -> fixed: scanHistory reads text blobs via `git cat-file --batch`, chunked at 64 MB; this repo 28 s -> 0.8 s.
- Minor 1 (duplicate tree+history finding) -> fixed: blobs equal to a current index entry are skipped in history; test "reports a tracked secret once".
- Minor 2 (history findings need rewrite) -> fixed: one clause in agent.md step 2.
- Minor 3 (text over 5 MB unscanned) -> not changed (deliberate limit, not requested).
- Verification: `node --test roles/` -> 71 pass, 0 fail.

## Review round 4
- Critical (unstaged edit/delete hides the committed blob) -> fixed: history skips an index blob only if its path is not in `git ls-files -m -d -z`; test "edited or deleted unstaged" (red -> green).
- Minor (multi-blob batch) -> fixed: test "last of several history blobs".
- Verification: `node --test` -> 86 pass, 0 fail.

## Out of scope
- AC6 (live bootstrap and slice check) is the SM's after merge.
- Text files between 5 and 50 MB are not content-scanned and not flagged (scan.js).
- `scan.js .` on this repo flags prose "password:" lines in work/8/*.md and their history; harmless.
- plugin version not bumped.
