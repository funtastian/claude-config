# Test #76
STATUS: pass
## Trace
| Criterion | Test (file:name) | Coverage | Action |
|---|---|---|---|
| AC1 quote idiom reset --hard asks | guard.test.js #76 block: table('ask', bash -c ... reset --hard) | covered | none |
| AC2 --force) / --force" ask same reason; --force-with-lease) / " allow, both tools | #76 block: sameAsk x2, allow table, Bash+PowerShell | covered | none |
| AC3 clean --force / -d --force / -d -f / -fd / -fdx ask same reason; -n allow | #76 block: sameAsk loop, allow table | covered | none |
| AC4 cmd /c "git checkout ." / "git restore -- ." ask | #76 block: sameAsk x2 | covered | none |
| AC5 checkout -- p / HEAD -- p ask with "local changes"; main/-b x/x allow | #76 block: askLocal, allow table | covered | none |
| AC6 restore p / -- p / --source / --staged --worktree ask; --staged / -S allow | #76 block: askLocal, allow table | covered | none |
| AC7 timing: restore --staged x repeated allow; restore x / checkout -- x repeated ask, < 2 s | #76 block timedRun (ask rows); #65 block line ~600 timedRun allow row for restore --staged x | covered | none |
| AC8 reset HEAD~1 / --soft / --mixed allow; --hard HEAD~1 ask | #76 block tail tables | covered | none |
| AC9 old suite against new guard | ran BASE hooks/guard.test.js against the new guard (temp copy, removed): 599 pass, 2 fail, both the old "#65 timing git restore x repeated" allow row (Bash, PowerShell) | covered | none |
| AC10 sameAskT/timedT gone, rows run through sameAsk/timedRun, suite green | grep finds neither name; full suite 656 pass | covered | none |
## Gaps
- [2] git checkout -f, switch --discard-changes, stash drop have no decision (listed in implement.md as out of scope)
## Added tests
- none
## Failing tests (not committed)
- none. The 2 old-suite failures in AC9 are the intended S6 row (old expectation: `git restore x ` repeated allows). AC6 deliberately makes it ask; plan AC9 allows exactly that one row to be rewritten. No other old row changed decision, so no regression.
## Checks
- node --test hooks/guard.test.js -> 656 pass, 0 fail
- BASE guard.test.js vs new guard -> 599 pass, 2 fail (expected S6 rows only)
## Out of scope
- Force flag / `.` followed by `'` or `;` still no decision (guard.js)
