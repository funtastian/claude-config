# Review #6
VERDICT: changes-requested
## Checks
- node --test roles/ → 36 pass, 0 fail
- wc -c roles/tester/agent.md → 3051 chars (< 12,000); roles/tester/ref/coverage.md → 2597 chars
- git status --short (before writing review.md) → clean
## Spec
- AC1 plugin.json lists ./tester/agent.md, node --test passes → met (plugin.json:6, structure.test.js "plugin lists the tester agent")
- AC2 frontmatter name tester, model sonnet, tools Read, Edit, Write, Bash, Grep, Glob, < 12,000 chars → met (tester/agent.md:1-7, 3051 chars)
- AC3 test.md defines trace table, gaps with rating, added tests, checks; exact return block STATUS/FILE/CRITERIA/ADDED → met (tester/agent.md:29-58)
- AC4 lane M order BA → checkpoint → Dev → Tester → Reviewer; Tester fail re-dispatches Dev round 2 with test.md → met (SKILL.md:43, 82-85)
- AC5 behavioral; judged from wording only → wording supports it (step 4 adds a test for every missing criterion; trace row "missing | added test"), but the pass rule conflicts with it, see Important finding 1
- Plan decisions 1-7 (sonnet/medium, tests only, 1-10 rating with 7+ fixed, unit-first and no new deps, shared 2-round budget, reviewer reads test.md, attribution) → met
- Nothing unrequested; Tester also added to lane L (SKILL.md:43, 82) follows from the plan goal (lane L runs Dev → Reviewer as well), acceptable
## Findings
- [Important] roles/tester/agent.md:49 (with :23 and :37) The pass rule "every criterion covered or n/a" contradicts the rest of the file. (a) Step 4 says gaps rated below 7 are "only listed", so a criterion left `partial` with a low-rated gap forces `fail`, which sends Dev a round 2 with nothing to fix and burns the shared 2-round budget. (b) The trace row for AC5's case reads "missing | added test", so a literal reader also cannot pass after adding the test, and CRITERIA `<covered>/<total>` is ambiguous (before or after additions). → Say once what the Coverage column records and what pass means, e.g. "Coverage is the state you found; a row whose action is `added test` counts as covered. `pass` needs: no missing criterion left without an added test, no gap rated 7+ left open, no failing test, all checks green. CRITERIA counts covered rows after your additions." (confidence 85)
- [Important] roles/sm/skills/sm/SKILL.md:110 Step 8 collects `## Out of scope` only from implement.md and review.md. The new test.md also has an `## Out of scope` section (tester/agent.md:46, ground rule "No sidework" at :16), so the Tester's out-of-scope findings are never filed and are silently dropped. → Change to "implement.md, test.md (if present) and review.md". (confidence 88)
## Minor
- roles/dev/agent.md:21 ROUND 2 tells Dev to "Fix every Critical and Important finding" in REVIEW; when REVIEW is test.md there are no such findings, only "Failing tests (not committed)" and 7+ gaps. One clause ("if REVIEW is test.md: re-add each failing test from it and make it pass") would make round 2 unambiguous for a cold reader. Similarly SKILL.md:75 still says "REVIEW: <path to review.md for round 2>".
- roles/sm/skills/sm/SKILL.md:102 PR body links implement.md and review.md only; test.md (the criteria trace) is a useful link for the merge decision.
- roles/tester/agent.md:17 and :30 Two commit-message formats (`test: <what> (#<n>)` per test, `test: trace #<n>` for test.md) plus SKILL.md:83 `test: #<n> round <k>` for the SM's fallback commit; harmless but three conventions for one role.
## Out of scope
- none
