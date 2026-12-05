# Review #10
VERDICT: approve
## Checks
- `node --test roles/ hooks/` → 330 tests, 329 pass, 0 fail, 1 skipped (pre-existing skip)
- `git status --short` → clean before writing review.md
- `git grep "## Terms"` (outside work/) → no leftover references to the renamed Architect section
- No lint or build configured (no package.json at repo root)
## Spec
- AC1 five roles write `## Knowledge candidates` (term or rule, one-line definition, where seen, never ask); Explorer/PO none → met (roles/ba/agent.md:17, roles/architect/agent.md:16 + ref/design.md:44-48, roles/dev/agent.md:15, roles/tester/agent.md:16, roles/reviewer/agent.md:15; templates updated; tests `<role> writes ## Knowledge candidates without asking`, `<role> has no knowledge candidates section`)
- AC2 BA, Architect, Explorer, Tester, Reviewer, Dev read CONTEXT.md if it exists → met (BA/Explorer/Architect/Dev already did; tester/agent.md:15 and reviewer/agent.md:14 added; test `<role> reads CONTEXT.md if it exists`)
- AC3 one numbered question after approve, before PR, not after changes-requested or park → met (SKILL.md:127, 129-134; step 5b sits before step 6 "Open the PR")
- AC4 dedupe ignoring case, skip existing CONTEXT.md terms, at most 5 in role order → met (SKILL.md:131-133)
- AC5 accepted appended in glossary format, file created if missing, committed on item branch → met (SKILL.md:135)
- AC6 keep stays in phase file, reject dropped, no accept leaves CONTEXT.md unchanged → met (SKILL.md:136)
- AC7 no new candidates → no question, PR as before → met (SKILL.md:132 "None left: no question, go to step 6")
- AC8 unattended: no question, no park, CONTEXT.md unchanged, issue comment listing all as kept → met (SKILL.md:137)
- AC9 / AC10 live check on a later item → deferred by plan (runtime behavior, not verifiable in this diff; plan Scope "Done-when check: the SM runs the flow live on a later item")
- Architect `## Terms` renamed to `## Knowledge candidates` → within scope (plan assumption: Architect's terms are its candidates, no second list)
- Nothing unrequested added; no plugin version bump in the item (SM step 6 does it at hand-over)
## Findings
- none
## Minor
- roles/architect/ref/design.md:44-48 The text now requires "where it was seen", but the format example (`**Order**: ...` / `_Avoid_:`) shows no place for it, unlike the other roles' `- <term>: <definition> (seen: <where>)`. An Architect following the example may omit it, and the SM question then lacks "where seen" for those entries.
- roles/sm/skills/sm/SKILL.md:135 "appended to CONTEXT.md" is not anchored to the worktree (`<WT>/CONTEXT.md`), while the rest of the SKILL uses `git -C <WT>`; stating the path would keep the SM from writing to the main checkout.
- roles/structure.test.js:191-201 The second SM test pins exact phrases ("None left: no question, go to step 6"), so harmless rewording breaks it; acceptable for instruction-text tests but brittle.
## Out of scope
- none
