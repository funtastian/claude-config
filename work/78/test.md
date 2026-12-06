# Test #78
STATUS: pass
## Trace
| Criterion | Test (file:name) | Coverage | Action |
|---|---|---|---|
| AC1 Unicode spaces, -C/--no-pager + reset --hard, stash NBSP drop, checkout NBSP -f | guard.test.js #78 block: sameAsk loops over 4 spaces, `#78 ask` stash/checkout NBSP rows | covered | none |
| AC2 checkout -f/--force forms | guard.test.js `#78 <tool> ask:` checkout rows | covered | none |
| AC3 switch forms | `#78 <tool> ask:` switch rows | covered | none |
| AC4 stash drop/clear | `#78 <tool> ask:` stash rows | covered | none |
| AC5 clean path -f | sameAsk clean rows | covered | none |
| AC6 --work/--worktr/--w | `#78 <tool> ask:` restore rows | covered | none |
| AC7 pathspec-from-file | `#78 <tool> ask:` pathspec rows | covered | none |
| AC8 100000 NBSP stdin | sameAsk `git clean`+NBSP*100000+`-f` (spawned hook) | covered | none |
| AC9 allow list + existing suite | table('allow') rows (all listed commands) + full suite 931 pass | covered | none |
| AC10 Bash continuation | table allow CONT+--staged; `#78 Bash ask` CONT+a.js | covered | none |
## Gaps
- [2] Reasons for stash/switch only checked by keyword, as the plan allows → none needed (listed)
## Added tests
- none (all criteria already covered)
## Failing tests (not committed)
- none
## Checks
- node --test hooks/guard.test.js → 931 tests, 931 pass, 0 fail
- git status --short → clean before test.md
## Out of scope
- none
