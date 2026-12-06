# Test #65
STATUS: pass
## Trace
| Criterion | Test (file:name) | Coverage | Action |
|---|---|---|---|
| AC1 500 KB push --force < 2 s, ask | hooks/guard.test.js: `#65 timing ... push x repeated + --force` | covered | none |
| AC2 line continuations (Bash + PS) | guard.test.js: #65 Task 5 sameAskT rows | covered | none |
| AC3 git.exe (Bash + PS) | guard.test.js: #65 Task 2 rows | covered | none |
| AC4 quoted option words | guard.test.js: #65 Task 3 rows incl. `$'-C'` | covered | none |
| AC5 ANSI-C quote | guard.test.js: #65 Task 4 table('ask') | covered | none |
| AC6 quoted git mention no decision | guard.test.js: #65 Task 6 rows | covered | none |
| AC7 `git -C dir commit -m "..."` no decision | guard.test.js: #65 Task 7 | covered | none |
| AC8 500 KB timings, all listed inputs | guard.test.js: #65 timing rows (Tasks 1,2,3,5,6,8) | covered | none |
| AC9 pins (deny/ask rows, force-with-lease, PS Join-Path) | guard.test.js: #65 Tasks 6-8; pre-existing line 310 | covered | none |
| AC10 each command has a row, suite passes | whole file | covered | none |
## Gaps
- [2] Issue item 7 (header comment lists all ask rules) has no test; documentation only → listed
## Added tests
- none
## Failing tests (not committed)
- none
## Checks
- node --test hooks/ → 529 tests, 528 pass, 0 fail, 1 skipped (existing skip); no lint configured
## Out of scope
- none
