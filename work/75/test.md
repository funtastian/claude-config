# Test #75
STATUS: pass
## Trace
| Criterion | Test (file:name) | Coverage | Action |
|---|---|---|---|
| AC1 loop body deny + #73 row flipped | hooks/guard.test.js #75 block (while loop deny rows) and the flipped AC9 row of #73 | covered | none |
| AC2 loop body allow (filtered `.`, echo) | hooks/guard.test.js #75 block allow rows | covered | none |
| AC3 dd continuation deny (LF, CRLF) | hooks/guard.test.js #75 block dd deny rows | covered | none |
| AC4 dd allow rows | hooks/guard.test.js #75 block dd allow rows | covered | none |
| AC5 home/drive-root deny (PS and Bash) | hooks/guard.test.js #75 block (RIF deny table, Bash `$HOME/` rows) | covered | none |
| AC6 home subfolder allow rows | hooks/guard.test.js #75 block allow tables; existing `${env:HOME}` PS row is in the earlier block | covered | none |
| AC7 regex no-filter patterns | hooks/guard.test.js #75 block AC7 rows | covered | none |
| AC8 grep pattern slot | hooks/guard.test.js #75 block AC8 rows | covered | none |
| AC9 stage.del known limits | hooks/guard.test.js #75 block (two allow rows labelled known limit) | partial | listed |
| AC10 full suite and 500 KB timing per new check | hooks/guard.test.js scanTimed rows; full suite 866/866 | covered | none |
## Gaps
- [3] AC9 rows say "see the stage.del follow-up issue" but name no issue number → the row cannot point to a tracker until the issue exists (listed)
## Added tests
- none (every criterion already had rows)
## Failing tests (not committed)
- none
## Checks
- node --test hooks/guard.test.js → 866 pass, 0 fail
- git status --short before this file → clean
## Knowledge candidates
- disk-device check (dd rule): a dd word followed on the same logical line (backslash continuations joined) by of=/dev/ denies (seen: hooks/guard.js)
- known limit: a test row asserting today's unwanted decision, labelled with the tracking issue (seen: hooks/guard.test.js #75 block)
## Out of scope
- none
