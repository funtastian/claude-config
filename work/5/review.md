# Review #5
VERDICT: approve
## Checks
- `node --test roles/` → 31 tests, 31 pass, 0 fail (includes roles/structure.test.js: 6 tests)
- `node --test` (repo root, full suite incl. hooks/) → 35 tests, 35 pass, 0 fail
- no lint or build configured (no package.json, no repo CLAUDE.md)
- `roles/licenses/speckit.MIT.txt` vs source copy `scratchpad/src/speckit/LICENSE` (CRLF-normalized diff) → identical
- `wc -c`: ba/agent.md 2573, ba/ref/clarify.md 2189, ba/ref/plan-template.md 2037 (dev/agent.md 2857, reviewer/agent.md 2461 for comparison)
## Spec
- AC1 plugin.json lists ./ba/agent.md, all listed agent files exist → met (roles/.claude-plugin/plugin.json:6; structure.test.js "plugin lists the ba agent" + per-agent existence test)
- AC2 ba frontmatter name/model/effort/tools/omitClaudeMd and < 12,000 chars → met (roles/ba/agent.md:1-8; structure.test.js "ba frontmatter", size 2573)
- AC3 structure test covers every role (name, model, tools, size cap) → met (structure.test.js loops over plugin.agents; runs under `node --test roles/`)
- AC4 vague story, no ANSWERS → `STATUS: questions`, 1-5 numbered questions with recommended answers, no plan.md → met by wording (roles/ba/agent.md step 2 first bullet, Return block; clarify.md §2-3). Behavioral run left to the SM per SM notes.
- AC5 with ANSWERS → plan.md with goal, scope, out of scope, every AC a pass/fail Given/When/Then → met by wording (agent.md step 2 third bullet + step 3; plan-template.md story template and Criteria rules). Behavioral run left to the SM.
- AC6 SM lane M: BA → checkpoint → Dev → Reviewer; question round numbered with recommended answers → met (roles/sm/skills/sm/SKILL.md:43, :45-56)
- AC7 THIRD_PARTY names grilling, to-spec, Spec Kit clarify with licenses; Spec Kit MIT text present → met (roles/THIRD_PARTY.md:10-11, roles/licenses/speckit.MIT.txt; test "third-party attribution")
- Plan decisions 1-8 (business side only, two dispatches max, unattended → needs-you, modes, opus/high/tools/omitClaudeMd, checkpoint, lane M/L order, sources) → met
- Out of scope respected: no plugin version bump (still 0.4.2), no Tester/Architect/knowledge work
## Findings
- none
## Minor
- roles/sm/skills/sm/SKILL.md:53-56 For lane L, the `STATUS: done` bullet says "checkpoint" immediately, while :43 says the SM first adds approach and tasks to plan.md, commits, then checkpoints. A cold reader following 2b literally checkpoints too early in lane L; add "(lane L: add approach and tasks first, see step 2)" to the done bullet.
- roles/sm/skills/sm/SKILL.md:53 "verify status shows only plan.md ... and commit it" runs after every dispatch, but after `STATUS: questions` there is no plan.md to commit. Scope the line to `STATUS: done` (or say "verify status is empty" for questions).
- roles/ba/agent.md:15 No-sidework rule says non-blocking findings are dropped ("otherwise leave it out"), unlike Dev/Reviewer which report them under Out of scope and SKILL.md:11 ("reported by a role, becomes a new issue"). Also "goes in QUESTIONS only if it blocks the criteria" mixes sidework with blocking questions. Consider an `OUT OF SCOPE:` return line or plan.md section so the SM can file them, or accept the drop explicitly.
- roles/ba/agent.md:28 Step 4 check "every Scope item has a criterion" does not fit MODE discovery (no criteria by design); and roles/ba/ref/plan-template.md:42 "Write `CRITERIA: 0`" refers to the return block, not plan.md, which reads oddly inside a plan.md template. Say "skip in discovery" and "return `CRITERIA: 0`".
- roles/sm/skills/sm/SKILL.md:3 Frontmatter description still says "(Dev, Reviewer, more to come)"; the BA now exists.
## Out of scope
- roles/sm/skills/sm/SKILL.md:60-67 step 3 hard-codes `lane: S`, "the spec for lane S" and `Started (lane S).` for all lanes (pre-existing; already noted in implement.md).
- roles/sm/skills/sm/SKILL.md: no resume rule for an item whose plan.md already exists, or for picking up user answers after an unattended `needs-you` questions stop (how ANSWERS are collected from the issue comment). Pre-existing gap in the bridge flow, worth an issue.
