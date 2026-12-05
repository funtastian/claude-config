# Test #18
STATUS: pass
## Trace
| Criterion | Test (file:name) | Coverage | Action |
|---|---|---|---|
| AC1 three mention commands allowed | hooks/guard.test.js (AC1 section) | covered | none |
| AC2 real dangerous commands deny (Bash + PowerShell) | hooks/guard.test.js (AC2 table) | covered | none |
| AC3 executed/may-be-executed text deny | hooks/guard.test.js (AC3 table) | covered | none |
| AC4 mentions allowed (Bash, heredocs, $( ), PowerShell) | hooks/guard.test.js (AC4 tables) | covered | none |
| AC5 git ask rules, deny beats ask | hooks/guard.test.js (AC5 table) | covered | none |
| AC6 quoting tricks / malformed deny | hooks/guard.test.js (AC6 + fail-closed tables) | covered | none |
| AC7 allowed-today stays allowed, silent contract | hooks/guard.test.js (AC7 + empty/invalid/missing tests) | covered | none |
| AC8 500 KB inputs under 2 s | hooks/guard.test.js (AC8 section) | covered | none |
| AC9 node --test, no deps, AC1 red on base guard | hooks/guard.test.js (GUARD_SCRIPT switch); implement.md reports 31 red on base | covered | none |
## Gaps
- [2] Cross-check of every plan example string against the test file found only line-break notation differences (plan uses a line-break glyph, tests use a newline constant); all examples are present → none (listed)
## Added tests
- none
## Failing tests (not committed)
- none
## Checks
- node --test hooks/ → 220 tests, 219 pass, 0 fail, 1 skipped (pre-existing statusline skip)
- git status → clean before test.md; no lint config in repo
## Out of scope
- none
