# Test #8
STATUS: pass
## Trace
| Criterion | Test (file:name) | Coverage | Action |
|---|---|---|---|
| AC1 plugin lists po; structure checks model/omitClaudeMd | roles/structure.test.js: po frontmatter, modes, checklist and return block | covered | none |
| AC2 scan.js 51 MB + token, exit 1; clean exit 0; gitignored skipped | roles/po/scripts/scan.test.js: scan.js lists a 51 MB file...; scan.js on a clean folder...; scanDir .env | covered | none |
| AC3 backlog.js two open items, continuation, checked skipped | roles/po/scripts/backlog.test.js: parseBacklog...; backlog.js CLI prints the JSON | covered | none |
| AC4 agent: modes, checklist, bootstrap order, stop rule, return block | roles/structure.test.js: po frontmatter, modes, checklist and return block | covered | none |
| AC5 SM step 0 bootstrap, 1a slice/triage | roles/structure.test.js: SM dispatches the PO for bootstrap, slice and triage | covered | none |
| AC6 live bootstrap and slice | live run (SM, after merge) | n/a | listed |
## Gaps
- [2] AC6 behavior cannot be unit tested; live run by SM → n/a (listed)
## Added tests
- none
## Failing tests (not committed)
- none
## Checks
- node --test . (in roles/) → 67 pass, 0 fail
## Out of scope
- none
