# Review #95
VERDICT: changes-requested
## Checks
- `node --test roles/` → 115 pass, 0 fail (includes structure.test.js)
- no package.json, lint or build in this repo; hooks/*.test.js untouched by the diff, not run
- `grep -rn "Given" roles` (leftover Given/When/Then wording) → none left
## Spec
- Plan template has the EARS form → met (roles/ba/ref/plan-template.md:20, `When <trigger>, the <system> shall <observable response>`)
- Plan template has the verification table (input, expected output, test) → met (plan-template.md:22-24, keyed by AC ID)
- BA prompt writes EARS criteria, each with a table row → met (roles/ba/agent.md:27; plan-template.md:50 "one table row per criterion")
- Tester checks each table row has a test → met in substance (roles/tester/ref/coverage.md:7-9), but see the findings on step 1 and on `partial`
- structure.test.js passes → met (115/115)
- Lean rule from the issue ("add no instruction that changes no behavior") → wrong for roles/tester/agent.md:21 (see findings)
- SM checkpoint "criteria (at most 10 lines)" (roles/sm/skills/sm/SKILL.md:81) → still works: at most 10 ACs, one line each; the table is not part of the criteria lines
- Architect COVERAGE n/n (roles/architect/agent.md:22,41) → still maps: ACs keep the IDs AC1..ACn, and the table is keyed by the same IDs
- No leftover Given/When/Then in the bug-mode regression rule → met (plan-template.md:43)
## Findings
- [Important] roles/tester/ref/coverage.md:9 The new `partial` clause "or a table row has no test" contradicts `missing` ("no test"). Because the BA writes exactly one row per criterion, a row with no test is a criterion with no test. If the Tester files it as `partial`, it gets a 1-10 rating and only gaps rated 7+ get a test. A `missing` criterion always gets one, so the gate gets weaker. → Change the clause to "or the test does not use its table row's input or expected output". A row with no test then stays `missing`. (confidence 82)
- [Important] roles/tester/agent.md:21 "List every acceptance criterion and every verification-table row (one row each)" breaks the issue's lean rule. With one row per criterion, the extra clause either does nothing (coverage.md:7 already says to start from the table) or doubles the Trace rows. Doubled rows would change `CRITERIA: <covered>/<total>` from n to 2n. → Restore the original step 1 ("List every acceptance criterion (one row each).") and leave the table to coverage.md. (confidence 80)
## Minor
- none
## Knowledge candidates
- EARS criterion: an acceptance criterion written as "When <trigger>, the <system> shall <response>", one per behavior (seen: roles/ba/ref/plan-template.md:20)
- Verification table: a plan.md table with one row per AC (AC, Input, Expected output, Test) that the Tester traces to test setup and assertions (seen: roles/ba/ref/plan-template.md:22, roles/tester/ref/coverage.md:7)
## Out of scope
- none
