# Test #13
STATUS: pass
## Trace
| Criterion | Test (file:name) | Coverage | Action |
|---|---|---|---|
| AC1 repo half (no ExitPlanMode, valid JSON, other hooks kept, README) | hooks/remove-replaced.test.js:AC1 x2 | covered | added test |
| AC1 PC half (settings edit + backup) | none | n/a (deferred, outside repo) | listed |
| AC2 no Backlog line, Git + /roles:sm kept, README | remove-replaced.test.js:AC2, AC1/AC2 README | covered | added test |
| AC3 Roles heading, no Planning/Preferred workflows, no /goal | remove-replaced.test.js:AC3 | covered | added test |
| AC4 no superpowers/mattpocock-skills | remove-replaced.test.js:AC4 | covered | added test |
| AC5 Worktrees section | remove-replaced.test.js:AC5 | covered | added test |
| AC6 Model subagent part | remove-replaced.test.js:AC6 | covered | added test |
| AC7 memory deletion | none | n/a (deferred, outside repo) | listed |
| AC8 full suite passes | node --test hooks roles | covered | none |
| AC9 /context check | none | n/a (deferred, user) | listed |
| AC10 lanes S/M/L | none | n/a (deferred, user) | listed |
## Gaps
- [8] No test for removed Backlog line or any of AC1-6 → regression reintroducing them (added)
- [3] "unchanged other hook entries" checked only as present, not deep-equal to the old file → altered hook content (listed)
## Added tests
- hooks/remove-replaced.test.js (7 tests) → each AC1-AC6 repo-side claim; red if Backlog line, ExitPlanMode hook, /goal, superpowers, long Worktrees or missing Model note return
## Failing tests (not committed)
- none
## Checks
- node --test hooks roles -> 309 tests, 308 pass, 0 fail, 1 skipped (pre-existing)
## Out of scope
- none
