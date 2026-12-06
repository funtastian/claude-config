# Test #84
STATUS: pass
## Trace
| Criterion | Test (file:name) | Coverage | Action |
|---|---|---|---|
| AC1 checkout paths then -f/--force (both tools) | hooks/guard.test.js: "#84 <tool> ask: git checkout main a.js -f" and 3 siblings | covered | none |
| AC2 --pathspec-from-file | guard.test.js: "#84 <tool> ask: ...--pathspec-from-file..." (3 rows) | covered | none |
| AC3 quoted -f/--force on checkout | guard.test.js: "#84 <tool> ask" quoted rows (5) | covered | none |
| AC4 quoted force on switch | guard.test.js: "#84 <tool> ask: git switch ..." (3 rows) | covered | none |
| AC5 -C / -B no decision | guard.test.js: table('allow') -C/-B rows; Assumptions record decision | covered | none |
| AC6 everyday commands quiet, suite unchanged | guard.test.js: table('allow') 7 rows; full suite green, diff only adds rows | covered | none |
| AC7 500 KB timing | guard.test.js: timedRun '84 ...' (7 rows) plus existing repeated rows | covered | none |
## Gaps
- [3] Decision for -C/-B is not posted on issue #84 yet (SM task) -> none (listed)
## Added tests
- none (implementation tests already cover every criterion)
## Failing tests (not committed)
- none
## Checks
- node --test hooks/ -> 1033 tests, 1032 pass, 0 fail, 1 skipped (pre-existing skip)
## Out of scope
- none
