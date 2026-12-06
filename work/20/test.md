# Test #20
STATUS: pass
## Trace
| Criterion | Test (file:name) | Coverage | Action |
|---|---|---|---|
| AC1 regression forms deny | hooks/guard.test.js deny tables | covered | none |
| AC2 subshell/substitution deny | hooks/guard.test.js task 1 table | covered | none |
| AC3 long/mixed rm flags deny | hooks/guard.test.js task 3 table | covered | none |
| AC4 quoted rm deny | hooks/guard.test.js task 1/3 tables | covered | none |
| AC5 cmd rd/rmdir deny | hooks/guard.test.js task 4 tables | covered | none |
| AC6 prefixes deny | hooks/guard.test.js task 1 table | covered | none |
| AC7 old denies kept | hooks/guard.test.js task 2 tables | covered | none |
| AC8 ask kept | hooks/guard.test.js task 2 tables | covered | none |
| AC9 benign passes | hooks/guard.test.js task 2 tables | covered | none |
| AC10 each AC1-6 command in own test, suite green | hooks/guard.test.js | covered | none |
## Gaps
- [2] none significant; independent script run of every AC1-9 command under Bash and PowerShell matched expected decisions, and every AC1-6 command string appears in guard.test.js -> n/a (listed)
## Added tests
- none
## Failing tests (not committed)
- none
## Checks
- node --test hooks/ -> 403 tests, 402 pass, 0 fail, 1 skipped (pre-existing)
- ad hoc script (scratchpad) AC1-9 all commands x both tools -> 0 mismatches
- git status --short -> clean apart from test.md
## Out of scope
- none
