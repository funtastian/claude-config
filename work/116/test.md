# Test #116
STATUS: pass
## Trace
| Criterion | Test (file:name) | Coverage | Action |
|---|---|---|---|
| AC1 smell/lean to Out of scope | roles/structure.test.js:findings become issues, not fix rounds (#116) (reviewer agent.md + review.md asserts) | covered | none |
| AC2 approve despite Minor/non-blocking | same (approve rule "even if Minor notes") | covered | none |
| AC3 blocking -> changes-requested | none direct; reviewer/agent.md severity line lists spec gap and missing test as Important, step 6 gives changes-requested (text walkthrough OK) | partial | listed |
| AC4 Dev round 2 leaves Minor and gaps <7 | same test (dev asserts, "Minor only if trivial" gone) | covered | none |
| AC5 SM does not file Minor/gaps <7 | same test (step 8 slice) | covered | none |
| AC6 current item's milestone | same test (step 8 rule text) | covered | none |
| AC7 polish/fix milestone | same test | covered | none |
| AC8 none + report names it | same test (step 9 slice) | covered | none |
| AC9 no milestones, no note | step 8 "only if the repo has milestones"; step 9 "in a repo that has milestones" (walkthrough) | partial | listed |
| AC10 retro through step 8 | same test (step 11 "through step 8") | covered | none |
## Gaps
- [3] AC3: no assertion that Important lists spec gap/untested requirement → a rewrite dropping it (listed)
- [3] AC9: no assertion on the "only if the repo has milestones" clause (listed)
## Added tests
- none
## Failing tests (not committed)
- none
## Checks
- node --test roles/ → 122 pass, 0 fail
## Out of scope
- none
