# Test #19
STATUS: pass
## Trace
| Criterion | Test (file:name) | Coverage | Action |
|---|---|---|---|
| AC1 | hooks/guard.test.js:sameAsk -C push --force / -f | covered | none |
| AC2 | sameAsk -C reset --hard (+HEAD~1) | covered | none |
| AC3 | sameAsk -c push --force / reset --hard | covered | none |
| AC4 | table ask --git-dir forms | covered | none |
| AC5 | table ask --work-tree forms | covered | none |
| AC6 | table ask --no-pager forms | covered | none |
| AC7 | table ask (multi-option quoted, -C status, chained) | covered | none |
| AC8 | force-with-lease allow with/without options | covered | none |
| AC9 | sameAsk push main, clean -fd, branch -D, checkout . | covered | none |
| AC10 | table allow (4 commands) | covered | none |
## Gaps
- [3] Assumption options (-p, --bare, --exec-path, --paginate) and `restore .` had no test -> regression narrowing gitPrefix (added)
- [2] No test of a long run of global options for timing (listed)
## Added tests
- hooks/guard.test.js: table ask for `git -C ../repo restore .`, `-p`, `--bare`, `--exec-path=`, `--paginate` -> turns red if gitPrefix stops skipping generic options or restore rule loses prefix
## Failing tests (not committed)
- none
## Checks
- node --test hooks/ -> all pass, 0 fail, 1 pre-existing skip (statusline PC script absent); guard.test.js re-run green after addition
## Out of scope
- none beyond design.md Out of scope
