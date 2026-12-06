# Test #82
STATUS: pass
## Trace
| Criterion | Test (file:name) | Coverage | Action |
|---|---|---|---|
| AC1 issue forms denied (Bash, PowerShell, cmd in both) | hooks/guard.test.js #82 block, first three `table('deny')` rows | covered | none |
| AC2 other home glob spellings | #82 block: `~/.*`, `$HOME/.*`, `~//*`, `~/**`, `~/?*`, `${HOME}/*`, PS `~\*`, `$HOME\*.*`, `$env:USERPROFILE\*`, `${env:USERPROFILE}\*`, `$env:HOME\*`, `$env:HOMEDRIVE\*` | covered | none |
| AC3 current folder / root globs | #82 block: `./.*`, `.*`, `./*.*`, `*.*`, `/.*`, PS `.\*`, `C:\.*` | covered | none |
| AC4 for-loop deny rows | #82 block "Bash for-loops" deny table (6 rows, incl. multi-line) plus nested/else rows | covered | none |
| AC5 for-loop allow rows | #82 block for-loop allow table (4 rows) | covered | none |
| AC6 cmd del/erase /s drive root, both tools | #82 block loop over Bash and PowerShell (5 rows each) | covered | none |
| AC7 SystemDrive spellings | #82 block `$env:SystemDrive` deny table (5 spellings) | covered | none |
| AC8 subfolder / filtered globs allowed | #82 block Bash allow rows (6) and PS allow rows (4, incl. cmd del /s subfolder) | covered | none |
| AC9 earlier rows unchanged | diff only appends rows to guard.test.js; full suite green | covered | none |
| AC10 500 KB timing per new check | #82 block `scanTimed` rows: children glob, SystemDrive, for-loop, cmd del /s (harmless allow and ending deny) | covered | none |
## Gaps
- [2] Plan Findings (`../*`, `/c/*`, `%VAR%`, `*/`, cmd `del /s *`) have no rows; they are declared out of scope → listed
## Added tests
- none (all criteria already covered)
## Failing tests (not committed)
- none
## Checks
- node --test hooks/ → 1124 tests, 1123 pass, 0 fail, 1 skipped (pre-existing skip)
## Out of scope
- none beyond the plan Findings
