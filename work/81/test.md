# Test #81
STATUS: pass
## Trace
| Criterion | Test (file:name) | Coverage | Action |
|---|---|---|---|
| AC1 two issue forms deny | hooks/guard.test.js "AC9 (#81, fixed)" rows | covered | none |
| AC2 delete word as argument/option value | #81 block AC2 rows | covered | none |
| AC3 delete command word, with/without prefix | #81 block AC3 rows (allow) | covered | none |
| AC4 quoted rm run | #81 block, known limit (over-deny) | covered | none |
| AC5 piped while-read carry | #81 block, known limit (over-deny) | covered | none |
| AC6 PowerShell wsl for-loop | #81 block, known limit (gap); Bash-tool deny row | covered | added test (Bash-tool deny row) |
| AC7 real wipes deny | #81 block AC7 rows | covered | none |
| AC8 old rows unchanged | full suite | covered | none |
| AC9 500 KB timing pairs | #81 scanTimed rows | partial | added tests for everyday forms |
## Gaps
- [3] AC9 required allow row `find . -name x | xargs rm -rf; ` repeated is replaced by `xargs rm -f` (dev deviation: an `xargs rm -rf` run never closes at `;`, over-deny of the AC4 class) -> listed
- [5] No everyday allow rows (rm in build dirs, for loops, piped while-read) or their timing pairs -> added
## Added tests
- hooks/guard.test.js (end of #81 block): everyday allow rows (rm build dirs, local for-loops, piped while-read, xargs rm), Bash-tool wsl for-loop deny, 4 scanTimed rows (for loops, while-read pipes; allow and deny endings). Red if the command-word change denies everyday cleanups or goes superlinear.
## Failing tests (not committed)
- none
## Checks
- node --test roles/ hooks/ -> 1418 tests, 1417 pass, 0 fail, 1 skipped
## Knowledge candidates
- Command word: word naming a stage's command after prefix words; only a delete command word makes a delete stage (seen: plan.md)
## Out of scope
- `xargs rm -rf; ` repeated over-denies (run never closes at `;`), hooks/guard.js deleteDeny
