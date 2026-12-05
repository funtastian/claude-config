# Review #37
VERDICT: changes-requested
## Checks
- `node --test roles/` → 106 tests, 106 pass, 0 fail
- `git status --short` → clean (worktree untouched by review apart from this file)
- No lint or build configured for these docs.
## Spec
- SKILL.md 2b lane L `done` checkpoint before approach/tasks → met (declined with reason: current 2 / 2b / 2d order puts Explorer and Architect after the BA checkpoint and SKILL.md:69 says "A design is not a user checkpoint"; the bridge is gone). Must be stated in the PR body per "Done when".
- SKILL.md verify/commit plan.md scoped to `done` → met (SKILL.md:78: no changes after `questions`, plan.md-only check and commit after `done`).
- BA non-blocking findings reported so the SM files them → wrong (roles/ba/agent.md:15 routes them into plan.md `## Out of scope`, but that section already means deliberate scope exclusions; see Findings).
- BA step 4 criterion check vs MODE discovery → met (roles/ba/agent.md:28 "(not in MODE `discovery`)").
- plan-template "Write `CRITERIA: 0`" → met (roles/ba/ref/plan-template.md:40 "Return `CRITERIA: 0`").
- SKILL.md frontmatter "(Dev, Reviewer, more to come)" → met (already gone; SKILL.md:3 lists all roles). Must be stated in the PR body as already done.
## Findings
- [Important] roles/ba/ref/plan-template.md:13-14, roles/ba/agent.md:15, roles/sm/skills/sm/SKILL.md:153 plan.md's `## Out of scope` is the business scope-exclusion list ("what this deliberately does not do"). The change pours side findings into the same section and makes SM step 8 file "each finding" in it as a GitHub issue, so every deliberate non-goal of every M/L item (e.g. "no export to CSV") becomes a `chore` issue with `prio:3 ready`, and the SM has no rule to tell exclusions from findings. → Keep `## Out of scope` for exclusions (revert the template line to its old text) and give BA side findings their own section, e.g. `## Findings` (one line each, with why it matters) in plan-template.md and ba/agent.md:15; have SKILL.md step 8 collect that section from plan.md instead of plan.md's `## Out of scope`. (confidence 85)
## Minor
- work/37/implement.md "No test suite for these docs" is inaccurate: `roles/structure.test.js` asserts SM/BA wording (106 tests). A structure assertion for the new 2b `questions`/`done` split and the step 8 plan.md source would fit the existing pattern.
- roles/ba/agent.md:28 the inserted "(not in MODE `discovery`)" mid-list reads awkwardly; "every Scope item has a criterion (skip in MODE `discovery`)" is clearer.
- roles/sm/skills/sm/SKILL.md:78 says what to do with stray changes only for `done` ("revert anything else"); after `questions` it states "no changes at all" without the revert/note action.
## Out of scope
- roles/architect/ref/design.md:37 has the same conflation pre-existing: "A task with no criterion is cut or goes under Out of scope", and SM step 8 files design.md's `## Out of scope` as issues, so cut tasks get filed too.
