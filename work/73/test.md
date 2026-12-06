# Test #73
STATUS: pass
## Trace
| Criterion | Test (file:name) | Coverage | Action |
|---|---|---|---|
| AC1 four find/pipe forms allowed | hooks/guard.test.js #73 block (find -exec, find\|xargs, grep -rl, Get-ChildItem) | covered | none |
| AC2 three unclean-text forms allowed | hooks/guard.test.js #73 block (tar #, git commit "(temp)", ${HOME}) | covered | none |
| AC3 filtered find -delete allowed, row note | hooks/guard.test.js #73 block (note on move) | covered | none |
| AC4 unfiltered current-folder deletes deny | hooks/guard.test.js #73 block | covered | none |
| AC5 roots with filter still deny | hooks/guard.test.js #73 block (/, ~, $HOME, C:\, ..) | covered | none |
| AC6 unclean-text root deletes deny | hooks/guard.test.js #73 block | covered | none |
| AC7 PS newline ends statement | hooks/guard.test.js #73 block | covered | none |
| AC8 PS newline after pipe/comma still carries | hooks/guard.test.js #73 block | covered | none |
| AC9 loop-body known limit, points to #75 | hooks/guard.test.js #73 block | covered | none |
| AC10 full suite green, no other deny turned allow | full run; diff removes only the one allowed deny row | covered | none |
## Gaps
- [2] Code comment naming the two pipeOpen exceptions has no observable behavior → none (listed)
## Added tests
- none
## Failing tests (not committed)
- none
## Checks
- node hooks/guard.test.js → 646 pass, 0 fail
- git status --short → clean
## Out of scope
- none
