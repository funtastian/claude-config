# Test #126
STATUS: pass
LIVE: n/a no verification skill
## Trace
| Criterion | Test (file:name) | Coverage | Action |
|---|---|---|---|
| AC1 BA, Dev, Reviewer only | conductor.test.js: lane T runs BA, Dev and Reviewer only, and tells the Reviewer the lane | covered | none |
| AC2 parked item resumes at its role with answers | conductor.test.js: lane T parked at the Dev resumes at the Dev with the answers | covered | none |
| AC3 one fix round, then park | conductor.test.js: lane T has one fix round, then it parks | covered | none |
| AC4 objection goes BA, Dev, Reviewer | conductor.test.js: an objection in lane T goes BA, Dev, Reviewer | covered | none |
| AC5 SM picks T, L for security rules | structure.test.js: SM skill names lane T for text changes and lane L for security-sensitive rules; lane section also read | covered | none |
| AC6 comparison asked in lane T, not in lane S | conductor.test.js (lane T prompt); structure.test.js: Reviewer compares old and new text rule by rule in lane T only. No test checked the lane S prompt | partial | added test |
| AC7 text and tests merge without test.md | merge-gate.test.js: lane T: text and tests with a plan and a review merge without test.md | covered | none |
| AC8 more than text is held, file named | merge-gate.test.js: holds: lane T that changes more than text, naming the file | covered | none |
| AC9 OVER BUDGET and lane T in the log | conductor.test.js: lane T flags a role over its lane T budget and logs the lane; structure.test.js: README token budget | covered | listed (boundary) |
| AC10 full suite, 0 failures | node --test | covered | none |
## Gaps
- [7] No test checked that the Reviewer prompt outside lane T has no lane line → sending `LANE: T` in every lane would demand the rule comparison in lanes S, M and L (added)
- [5] AC9 is tested with 200K, which is over the budget of every lane → a lookup that reads another lane's table would still pass; no test sits between the lane budgets, such as a lane T BA at 75K not flagged (listed)
- [4] The Reviewer instruction test does not check "report every rule" under `## Rules` or the only-listed case → dropping either sentence stays green (listed)
## Added tests
- conductor.test.js: outside lane T the Reviewer is not told a lane, so no rule comparison is asked → red when the lane line is pushed for every Reviewer (checked by making that change, then reverting it)
## Failing tests (not committed)
- none
## Checks
- node --test (through checks.js) → 2141 passed, 0 failed
- conflict marker check from the CI workflow → no matches
## Out of scope
- roles/sm/skills/sm/SKILL.md:52: a one-line reword of a security-sensitive rule still fits the wording of lane XS ("one obvious edit"), which has no Reviewer; AC5 and the plan leave XS unchanged.
- roles/po/ref/ready.md:7 and roles/po/ref/slice.md:8 size items as "lane M or less" and do not mention lane T.
- No verification skill in this repo; `/roles:create-verification-skill` would add one.
