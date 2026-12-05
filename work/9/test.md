# Test #9
STATUS: pass
## Trace
| Criterion | Test (file:name) | Coverage | Action |
|---|---|---|---|
| AC1 3 clear items -> 3 PRs, loop ends on BACKLOG EMPTY | live run (SM, after merge) | n/a | none |
| AC2 ambiguous item parked with needs-you + questions | live run (SM, after merge); wording pinned in structure.test.js | n/a | none |
| AC3 every ask point states unattended outcome | roles/structure.test.js:SM unattended runs... | covered | added test |
| AC4 attended asks unchanged | roles/structure.test.js:SM unattended runs... (ask/wait text kept) | covered | added test |
| AC5 end-of-run list, PRs unmerged | live run (SM, after merge); format pinned in structure.test.js | n/a | none |
| AC6 max-iterations cap, labels unchanged | live run (SM, after merge) | n/a | none |
| AC7 no artifacts on claude-config | live run (SM, after merge) | n/a | none |
| AC8 token growth per item + verdict | roles/sm/skills/sm/scripts/growth.test.js (tool); comment on #9 is live run (SM, after merge) | covered (tool) | none |
| AC9 follow-up issue if notable | live run (SM, after merge) | n/a | none |
| AC10 README start command, needs-you, merges yours | roles/structure.test.js:SM unattended runs... | covered | added test |
## Gaps
- [3] AC3 is checked by text patterns, not by behavior of an SM run → a reworded ask point would turn the test red without being a real regression (listed; live run covers behavior)
- [3] Release-stage ask points not checked (stages do not exist yet, per plan) (listed)
## Added tests
- roles/structure.test.js:SM unattended runs... → SKILL.md has the Unattended section, park text at all 9 ask points, attended asks, summary format and promise; README has the start command; turns red if any of those lines is removed or changed
## Failing tests (not committed)
- none
## Checks
- node --test roles → 49 pass, 0 fail
- lint → none in project
## Out of scope
- none
