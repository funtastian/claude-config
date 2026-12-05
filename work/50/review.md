# Review #50
VERDICT: approve
## Checks
- `node --test roles/` → 83 tests, 83 pass, 0 fail
- New regression test against the pre-fix `scan.js` (ffa76b5, copied to a scratch folder) → fails (`AssertionError: --assume-unchanged`)
- Same test with only the `--skip-worktree` case, against the pre-fix `scan.js` → fails (`AssertionError: --skip-worktree`), so both cases are red without the fix
- No lint or build step in the repo (no package.json)
- `git status --short` → clean (worktree left as found)
## Spec
- Read `git ls-files -s -v -z` and skip a blob only when its entry is tagged `H` → met (roles/po/scripts/scan.js:76-77, regex `^H \d+ ...`)
- Regression test for each flag → met (roles/po/scripts/scan.test.js:169-188: one case for `--assume-unchanged` + edit, one for `--skip-worktree` + delete; each case fails on its own without the fix)
- Both repros exit 1 with an `@<sha>` finding → met (the test runs the CLI through `spawnSync` and asserts `status === 1` and `/a\.txt@[0-9a-f]{7}/`)
- `node --test roles/` passes → met (83/83)
- Nothing unrequested added → met (the diff only touches scan.js (2 lines plus a comment), scan.test.js and work/50)
## Findings
- none
## Minor
- roles/po/scripts/scan.js:77 Unmerged index entries (tag `M` under `-s -v`) no longer dedupe, so a tracked secret can be reported twice (tree plus `@sha`) during a merge conflict. This is conservative and harmless, so no change is needed.
## Out of scope
- none
