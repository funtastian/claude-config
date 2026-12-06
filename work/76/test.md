# Test #76
STATUS: pass
## Trace
| Criterion | Test (file:name) | Coverage | Action |
|---|---|---|---|
| Quote idiom in bash -c gets ask | hooks/guard.test.js #76 block, table('ask', bash -c ... reset --hard) | covered | none |
| `--force)` / `--force"` ask; `--force-with-lease)`/`"` allow | #76 block sameAsk + allow table, Bash and PowerShell | covered | none |
| `git clean --force`, `-f`, `-fd`, `-fdx` ask; `-n` allow | #76 block sameAsk loop + allow table | covered | none |
| Fourth item: rule added or decision written | checkout --/restore ask rows; soft/mixed reset allow rows; decision in implement.md | covered | none |
| `git checkout ."` / `git restore -- ."` ask (comment) | #76 block `cmd /c "git checkout ."` / restore rows | covered | none |
| Fold sameAskT/timedT into sameAsk/timedRun (comment) | no sameAskT/timedT left in file; shared helpers used | covered | none |
| No existing allow row changes | full suite, allow rows kept | covered | none |
## Gaps
- [2] `git checkout -f`, `switch --discard-changes`, `stash drop` have no decision → listed in implement.md as out of scope (listed)
## Added tests
- none (existing rows cover every criterion)
## Failing tests (not committed)
- none
## Checks
- node --test hooks/guard.test.js → 656 pass, 0 fail
## Out of scope
- Force flag / `.` followed by `'` or `;` still no decision (guard.js)
