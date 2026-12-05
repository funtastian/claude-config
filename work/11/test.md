# Test #11
STATUS: pass
## Trace
| Criterion | Test (file:name) | Coverage | Action |
|---|---|---|---|
| AC1 plugin lists release agent, model sonnet, omitClaudeMd | roles/structure.test.js:plugin lists the release agent... | covered | none |
| AC2 gates ref: 3 stages, cumulative, never-weaker, override reason | roles/structure.test.js:release gates define... | covered (keyword-level) | none |
| AC3 agent modes, STAGE/APPROVED, return block | roles/structure.test.js:plugin lists the release agent... | covered (keyword-level) | none |
| AC4 SM step 10 | roles/structure.test.js:SM dispatches release prepare... | covered (keyword-level) | none |
| AC5 fixture markers (script part) | roles/release/fixture.test.js (2 tests) | partial -> covered for script; agent behaviour is SM-behavioral | added test |
## Gaps
- [3] Doc tests are keyword checks; they cannot prove the agent actually refrains from deploying in prepare → listed (behavioral, SM after merge)
## Added tests
- roles/release/fixture.test.js: no markers exist before a stage runs; running deploy.js dev writes only dev.marker (runs in a temp copy). Red if fixture script writes extra markers or markers are committed.
## Failing tests (not committed)
- none
## Checks
- node --test roles/ -> 88 pass, 0 fail
## Out of scope
- none
