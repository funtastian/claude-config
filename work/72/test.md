# Test #72
STATUS: pass
## Trace
| Criterion | Test (file:name) | Coverage | Action |
|---|---|---|---|
| AC1 find -delete denied | hooks/guard.test.js: #72 block, table deny find rows | covered | none |
| AC2 find -exec rm / xargs rm denied | hooks/guard.test.js: #72 block, table deny rows | covered | none |
| AC3 harmless find/xargs allowed | hooks/guard.test.js: #72 block, table allow rows | covered | none |
| AC4 en/em dash parameters | hooks/guard.test.js: #72 AC4 rows (PowerShell + pwsh -c) | covered | none |
| AC5 ${HOME} | hooks/guard.test.js: #72 AC5 rows | covered | none |
| AC6 Remove-Item pipeline carry | hooks/guard.test.js: #72 AC6 rows | covered | none |
| AC7 drive-root spellings | hooks/guard.test.js: #72 AC7 rows | covered | none |
| AC8 ri/del/erase | hooks/guard.test.js: #72 AC8 rows | covered | none |
| AC9 500 KB timing, six shapes | hooks/guard.test.js: scanTimed rows | covered | none |
| AC10 existing suite unchanged and passing | full suite | covered | none |
## Gaps
- [3] No test for the plan's Findings forms (rm -rf ~/*, find -delete without path); they are documented as accepted/out of scope → none → listed
## Added tests
- none (every criterion already has rows in the #72 block)
## Failing tests (not committed)
- none
## Checks
- node --test hooks/ → 541 tests, 540 pass, 0 fail, 1 skipped (pre-existing skip)
## Out of scope
- Plan Findings (rm -rf ~/*, cmd del /s, Get-ChildItem -Recurse | Remove-Item -Force, find -exec rm without -r, find -delete without start path)
