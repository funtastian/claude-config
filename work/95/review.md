# Review #95 (round 2)
VERDICT: approve
## Checks
- `node --test roles/` → 115 pass, 0 fail (includes structure.test.js)
- No package.json, lint or build in this repo
- `grep -rn "Given" roles` → none left
## Spec
- Plan template has the EARS form → met (roles/ba/ref/plan-template.md:20)
- Plan template has the verification table (AC, input, expected output, test) → met (plan-template.md:22-24)
- BA writes EARS criteria with one table row each → met (roles/ba/agent.md:27, plan-template.md:50)
- Tester traces table rows → met (roles/tester/ref/coverage.md:7-9, reached through roles/tester/agent.md:23)
- structure.test.js passes → met
- Lean rule → met: tester/agent.md is no longer in the diff, and every line added changes how the BA writes or how the Tester classifies
- Round 1 finding coverage.md:9 (`partial` vs `missing`) → fixed: a row with no test now stays `missing`; `partial` covers a test that does not use the row's input or expected output
- Round 1 finding tester/agent.md:21 (redundant step 1) → fixed: original step 1 restored, so CRITERIA stays n/n
## Findings
- none
## Minor
- roles/tester/ref/coverage.md:7 The lead sentence "each row's input and expected output must appear in a test's setup and assertion" repeats what the covered/partial lines already say. It could be cut to "Start from the verification table." (harmless)
## Knowledge candidates
- EARS criterion: an acceptance criterion written as "When <trigger>, the <system> shall <response>", one per behavior (seen: roles/ba/ref/plan-template.md:20)
- Verification table: a plan.md table with one row per AC (AC, Input, Expected output, Test) that the Tester traces to a test's setup and assertion (seen: roles/ba/ref/plan-template.md:22, roles/tester/ref/coverage.md:7)
## Out of scope
- none
