# Test #12
STATUS: pass
## Trace
| Criterion | Test (file:name) | Coverage | Action |
|---|---|---|---|
| AC1 table with lane blocks, roles, budget, count | roles/structure.test.js:README token budget | missing | added test |
| AC2 counts match SM limits | none (read by hand: Dev 1-3 = 2 rounds + blocked re-dispatch; Tester/Reviewer 1-2; BA/Architect/Explorer match question, revise, coverage re-dispatch rules) | partial | listed |
| AC3 budget >= native max, basis named, no stand-in | roles/structure.test.js:README token budget (basis, no stand-in); >= check by hand | partial | added test |
| AC4 README states sources, /usage, rerun | roles/structure.test.js:README token budget | missing | added test |
| AC5 SM logs role, round, tokens | roles/structure.test.js:SM skill logs tokens | missing | added test |
| AC6 OVER BUDGET flag and report | roles/structure.test.js:SM skill logs tokens | missing | added test |
| AC7 Architect files smaller | roles/structure.test.js:architect files are smaller | missing | added test |
| AC8 behavior unchanged, suite passes | existing architect tests in structure.test.js | covered | none |
| AC9 rerun after merge | none | deferred (behavioral after merge) | none |
## Gaps
- [4] AC2 count-vs-SM-limit match is prose, not machine-checkable → count drift (listed)
- [4] AC3a budget >= highest native figure not asserted → a budget lowered below a measurement (listed)
## Added tests
- roles/structure.test.js:README token budget -> lanes S/M/L have the exact role rows, K budgets, counts, native/estimate basis, no stand-in figure, source statements; red if a row, budget or basis is dropped
- roles/structure.test.js:SM skill logs tokens per dispatch and flags OVER BUDGET -> red if the token-log line format, notification source, flag or report instruction is removed
- roles/structure.test.js:architect files are smaller than at the base commit -> red if Architect files grow back to 9432 chars or more
## Failing tests (not committed)
- none
## Checks
- node --test -> 68 pass, 0 fail, 1 skipped (pre-existing)
## Out of scope
- none
