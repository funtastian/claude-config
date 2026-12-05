# Review #7
VERDICT: changes-requested
## Checks
- `node --test roles/` → 43 pass, 0 fail
- `wc -c` → explorer/agent.md 2,165, architect/agent.md 3,550 (both < 12,000); sm SKILL.md 9,562 (~2.4K tokens, +~0.9K vs base)
- `wc -w` → architect/ref/design.md 490, architect/ref/seams.md 428 (both < 1,500)
- `git status --short` → clean
## Spec
- AC1 plugin.json lists ./explorer/agent.md and ./architect/agent.md; tests pass → met (plugin.json:6, structure.test.js:288)
- AC2 explorer haiku + Read, Grep, Glob, Write; architect opus/high + same tools; both < 12,000 chars → met (frontmatter; tests at structure.test.js:293, 302)
- AC3 design.md template has options, decision, tasks with files + criteria, Coverage line; return block = decision 5 → met (architect/agent.md:59-83, architect/ref/design.md:6-31)
- AC4 SM lane L order BA → checkpoint → Explorer → Architect → Dev → Tester → Reviewer, one handback to BA, no "bridge" → met as worded (SKILL.md:43, 58-64), but the handback round trip is underspecified (see Findings)
- AC5 (behavioral, judged from wording) → wording supports it: full mode demands 2–3 options, a decision and covering tasks (architect/agent.md:53-57); a conflict yields no design.md and `STATUS: handback` (architect/agent.md:52, 83)
- Decision 7 attribution: THIRD_PARTY rows + header comments in all four new files → met
- Out-of-scope items respected: no version bump, no #10 knowledge flow → met
## Findings
- [Important] roles/sm/skills/sm/SKILL.md:62-63 (with roles/ba/agent.md:9,17,19) The handback round trip is not defined end to end. (a) The BA is re-dispatched with only `ANSWERS: conflict from Architect: …`, but the BA reads issue.md (not the existing plan.md), treats ANSWERS as "the user's answers", and has a hard "at most two dispatches per issue" rule; on an item that already had a questions round, a cold BA rewrites plan.md from issue.md and drops the user's earlier answers, while this third dispatch contradicts its own rule. (b) On the re-run the Architect gets `ANSWERS: <none|conflict reply>`, but "conflict reply" is never defined, and Architect step 3 (architect/agent.md:52) depends on ANSWERS carrying the conflict it raised plus the BA's resolution to avoid a repeat handback. → In SM 2d, spell out both payloads, e.g. BA: `ANSWERS: <earlier user answers or none>; conflict from Architect: <CONFLICT>`; Architect on the re-run: `ANSWERS: conflict: <CONFLICT>; BA revised plan.md`. Add one line to ba/agent.md: "ANSWERS with a conflict from Architect: start from the existing plan.md, change only the criteria it names; this dispatch is outside the two-dispatch limit." (confidence 80)
## Minor
- roles/sm/skills/sm/SKILL.md:62 `git status --short` lacks `-C <WT>` and "note it in status.md", unlike 2b/2c; make it match.
- roles/sm/skills/sm/SKILL.md:64 "re-dispatch once with the gap as ANSWERS" gives the Architect a third ANSWERS meaning its file never mentions, and no rule for a second n/m result (suggest: still not n/n → needs-you).
- roles/architect/agent.md:59-71 the inline template omits `## Assumptions`, which step 3 (line 52) and ref/design.md:28 use; add it so the two templates agree.
- roles/sm/skills/sm/SKILL.md:63 "repeat 2c–2d" re-runs the Explorer after a criteria-only change; "repeat 2d (2c only if scope changed)" would save a dispatch.
- roles/sm/skills/sm/SKILL.md:110 PR body links implement/test/review but not design.md for lane L.
## Out of scope
- roles/sm/skills/sm/SKILL.md:70 status.md template says `lane: S` for every lane (known, #36).
