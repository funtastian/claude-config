# Review #116
VERDICT: approve
## Checks
- `node --test roles/` → 122 tests, 122 pass, 0 fail (includes "findings become issues, not fix rounds (#116)")
- `git status --short` → clean worktree
- hooks/ suite skipped per SM note (diff does not touch hooks/)
## Spec
- Done when (1): findings that don't block the item's criteria become issues, not fix rounds → met (reviewer/agent.md:26-27 and reviewer/ref/review.md:42-44 drop maintainability from Important and route maintainability/smell/lean to Out of scope; SM step 8 files Out of scope entries)
- Done when (2): each filed issue gets the fitting open milestone when the repo has milestones → met (sm/SKILL.md:157)
- AC1 maintainability/smell/lean to Out of scope, not counted → met (reviewer/agent.md:27, ref/review.md:44; asserted in structure.test.js:184-188)
- AC2 approve despite Minor/non-blocking → met (reviewer/agent.md:27 "even if Minor notes or Out of scope entries exist"; asserted)
- AC3 blocking → changes-requested → met (reviewer/agent.md:26-27, Important = spec gap, scope creep, missing test; text-only, Tester rated the missing assertion 3)
- AC4 Dev round 2 leaves Minor and gaps <7 → met (dev/agent.md:22; asserted, including absence of "Minor only if trivial")
- AC5 Minor notes and gaps <7 not filed → met (sm/SKILL.md:154; asserted on the step 8 slice)
- AC6 current item's open milestone → met (sm/SKILL.md:157; asserted)
- AC7 oldest open "polish"/"fix" milestone, any case → met (sm/SKILL.md:157; asserted)
- AC8 none + step 9 names issues without milestone → met (sm/SKILL.md:157, 161; asserted on step 9 slice)
- AC9 tooling repo: no milestone, no note → met (sm/SKILL.md:157 "only if the repo has milestones", :161 "in a repo that has milestones"; not asserted, Tester rated 3)
- AC10 retro follow-ups through step 8 → met (sm/SKILL.md:174, unchanged; asserted)
- Scope creep → none found; "scope creep" added to the Important list in reviewer/agent.md matches the plan's blocking definition and ref/review.md already had it.
## Findings
- none
## Minor
- roles/reviewer/ref/review.md:31-34 The Lean axis still says "Flag, with the usual confidence and severity" and includes "Performance or memory against a stated criterion", while the new line 44 says any lean problem is not blocking. A missed stated performance criterion is a criterion failure (blocking per the plan), so the two lines can be read against each other; a clause like "except a stated criterion, which is a spec gap" would settle it.
- roles/sm/skills/sm/SKILL.md:157 "the current item" is undefined inside the epic retrospective (step 11); the plan's assumption (the merged child that triggered the retro) is not written down. The natural reading still works, so no change is required.
## Knowledge candidates
- Blocking finding: Critical or Important (failing checks, wrong behavior, data loss, security, spec gap, scope creep, untested requirement); only these cause `changes-requested` and a Dev fix round (seen: roles/reviewer/ref/review.md:44, roles/reviewer/agent.md:26-27)
- Findings milestone rule: a filed finding gets the current item's open milestone, else the oldest open milestone titled with "polish" or "fix", else none and the step 9 report names it; tooling repos get none (seen: roles/sm/skills/sm/SKILL.md:157, :161)
## Out of scope
- PO slice/triage/bootstrap issues and the SM's request-in-words issue get no milestone, which breaks the global "every open issue except epics has a milestone" rule (global/CLAUDE.md:63); already listed in plan.md Findings for the SM to file.
