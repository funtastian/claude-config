# Review #67
VERDICT: changes-requested
## Checks
- node --test roles/ → 117 tests, 117 pass, 0 fail
- AC9 char growth vs BASE (`git show <BASE>:roles/<r>/agent.md | wc -m` vs HEAD) → ba +246, explorer +139, architect +150, dev +191, tester +226, reviewer +87, po +52, release +52; all <= 600
- AC9 size limits: `git diff <BASE>...HEAD -- roles/structure.test.js` has no removed lines → no limit raised
- roles/ref/lean.md → 130 words (wc -w)
- git status → clean worktree
## Spec
- AC1 single shared standard < 1,500 words, four sections → met (roles/ref/lean.md, 130 words; test "lean standard is one short file...")
- AC2 applies only where the issue touches it; nothing beyond the criteria → met (lean.md:3)
- AC3 pointer in all eight agents, no copied sections (senior framing dropped by the user) → met (test "<role> points to the lean standard..." x8); see finding on PO/Release
- AC4 BA UX-state and numeric criteria, neither otherwise → met (roles/ba/agent.md:27)
- AC5 Explorer lists reuse; Architect names reuse and meets numbers → partial: Architect met (roles/architect/agent.md:26); Explorer step 3b exists but explore.md has no slot for the list (finding below)
- AC6 Dev search and reuse, smallest change, no dead code → met (roles/dev/agent.md:23)
- AC7 Tester measures against the stated number, one test per UX state, none otherwise → met (roles/tester/agent.md:24)
- AC8 Reviewer Lean axis, existing confidence/severity, Minor <= 5 in total → met (roles/reviewer/agent.md:25, roles/reviewer/ref/review.md:30-35)
- AC9 growth <= 600 chars per agent, no limit raised → met (Checks)
- AC10 node --test roles/ 0 failures → met (Checks)
## Findings
- [Important] roles/po/agent.md:10, roles/release/agent.md:10 The bare "Lean standard: `${CLAUDE_PLUGIN_ROOT}/ref/lean.md`." changes no behavior: neither agent has a step that applies it, the line does not even say to read it, and lean.md is about acceptance criteria and code changes, which PO and Release do not author or write. Under the user's binding "no instructions which are in the result useless", these two pointers do not earn their place. → Remove both lines and drop 'po' and 'release' from `leanRoles` in roles/structure.test.js:143; record in implement.md under Deviations that the "every role's agent file points" done-condition is narrowed to the six roles with a lean step (user, 2026-12-06). (confidence 85)
- [Important] roles/explorer/agent.md:23 Step 3b tells the Explorer to "list existing code that already does part of what the plan asks", but the fixed explore.md template (roles/explorer/agent.md:28-42) has no section for it, so the list has nowhere to go and is likely dropped or buried under Patterns; the Architect's "name the existing code it reuses" then has no Explorer input. → Add one template section, e.g. `## Reuse` / `- <existing code that already does part of the plan, file:line; or "none found">`, and fold 3b into step 3 ("...and list existing code that already does part of it ...") so the step and the output match (adds roughly 80 chars, still well under the 600 cap). (confidence 80)
## Minor
- roles/structure.test.js:164 `assert.match(read('ba/agent.md'), /number/i)` already passes at BASE ("Each question is numbered"), so it proves nothing; match `/criterion with a number/i` instead.
- roles/structure.test.js:141 Comment says "shared lean standard and senior framing"; senior framing was dropped, so the comment is stale.
- roles/tester/agent.md:24, roles/explorer/agent.md:23 "3b." is not a Markdown list marker, so it renders as a run-on of step 3; renumber or merge into the preceding step.
- roles/architect/agent.md:26 The lean.md path sits inside the "(or "none found"; ...)" parenthetical, which reads as part of the fallback value; move it to the end of the sentence or drop it (the Architect has no other use for lean.md).
## Out of scope
- none
