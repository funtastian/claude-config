# Review #7
VERDICT: approve
## Checks
- `node --test roles/` → 44 pass, 0 fail (incl. new "handback round trip: BA revise mode and SM wiring")
- `wc -c` → explorer/agent.md 2,165, architect/agent.md 3,653 (both < 12,000); ba/agent.md 2,937; sm SKILL.md 9,807
- `grep -i bridge roles/sm/skills/sm/SKILL.md` → no match
- `git status --short` → clean
## Spec
- AC1 plugin.json lists ./explorer/agent.md and ./architect/agent.md; tests pass → met
- AC2 explorer haiku + Read, Grep, Glob, Write; architect opus/high + same tools; both < 12,000 chars → met (unchanged since round 1, tests pass)
- AC3 design.md template has options, decision, tasks with files + criteria, Coverage line; return block = decision 5 → met; `## Assumptions` now in the inline template too (architect/agent.md:37)
- AC4 lane L order BA → checkpoint → Explorer → Architect → Dev → Tester → Reviewer; one handback re-dispatches the BA; no "bridge" → met (SKILL.md:43, 61-64)
- Round 1 Important (handback round trip) → fixed as the SM decided: BA `MODE: revise` + `CONFLICT:` reads the existing plan.md, keeps `## Answers`, records `## Revisions`, outside the two-dispatch limit (ba/agent.md:10, 16, 20; SKILL.md:54, 63); commit `plan: #<n> revised`, BA checkpoint again, 2c only if scope changed, then 2d (SKILL.md:63); Architect re-run gets no ANSWERS and treats `## Revisions` as the BA's reply, never re-raising the same conflict (architect/agent.md:11, 23); second handback → needs-you (SKILL.md:63); covered by a structure test (structure.test.js:125-130)
- AC5 (behavioral) → wording supports it; checked live by the SM after merge
- Decision 7 attribution and out-of-scope items (no version bump, no #10 flow) → still met
## Findings
- none
## Minor
- roles/ba/agent.md:20 + roles/sm/skills/sm/SKILL.md:63 the revise `questions` branch is open-ended: step 0 skips step 2, so the "never questions when ANSWERS is given" rule and the unattended → needs-you rule don't apply, and the SM text doesn't say what follows "ask the user". Suggest: "then re-dispatch `MODE: revise` once with ANSWERS; it must return `done`; unattended → needs-you".
- roles/sm/skills/sm/SKILL.md:63 the `plan: #<n> revised` commit has no `git -C <WT> status --short` check, unlike every other role commit.
- roles/sm/skills/sm/SKILL.md:50 the 2b dispatch block lists `MODE: <story|bug|discovery>`; `revise` appears only in 2d. Fine as is, but adding it keeps the dispatch template complete.
- roles/architect/agent.md:37 vs roles/architect/ref/design.md:27 `## Assumptions` sits after Decision in the inline outline but after Coverage in the ref template; pick one order.
- roles/ba/ref/plan-template.md has no `## Revisions` section; the BA learns it only from step 0. One template line would keep the two in step.
## Out of scope
- SM step 3's status.md template says `lane: S` for every lane (tracked as #36).
