# Implement #37
## Summary
Polish of BA role and SM wording from the #5 review. Docs-only edits to the SM skill and BA files.
## Behaviors
- SM step 2b: plan.md verify/commit scoped to `STATUS: done` (none after `questions`) -> roles/sm/skills/sm/SKILL.md
- BA non-blocking findings go under a new `## Findings` section in plan.md (`## Out of scope` stays for exclusions); SM step 8 collects it -> ba/agent.md, ba/ref/plan-template.md, SKILL.md
- BA step 4 criterion check skipped for discovery; template says "Return `CRITERIA: 0`" -> ba/agent.md, plan-template.md
## Verification
`node --test roles/` -> 106 pass, 0 fail (structure tests do not cover the new wording)
## Deviations
none. Plugin version not bumped (per ANSWERS).
## Skipped (already satisfied)
- Lane L `done` checkpoint before approach/tasks: current 2b/2d order has the design after the checkpoint and says a design is not a user checkpoint.
- Frontmatter "(Dev, Reviewer, more to come)": no longer present; description lists all roles.
## Review round 2
- Important (Out of scope conflation) -> fixed: own `## Findings` section; template line reverted; step 8 collects it.
- Minor (agent.md:28 wording) -> fixed. Minor (SKILL.md:78 revert action after `questions`) -> fixed.
- Minor (structure assertion) -> not done: spec did not ask for it.
## Out of scope
- roles/architect/ref/design.md:37 conflates cut tasks with Out of scope, which SM step 8 files as issues (reviewer finding).
