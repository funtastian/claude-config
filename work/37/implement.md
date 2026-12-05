# Implement #37
## Summary
Polish of BA role and SM wording from the #5 review. Docs-only edits to the SM skill and BA files.
## Behaviors
- SM step 2b: plan.md verify/commit scoped to `STATUS: done` (none after `questions`) -> roles/sm/skills/sm/SKILL.md
- BA non-blocking findings go under `## Out of scope` in plan.md; SM step 8 collects plan.md too -> ba/agent.md, ba/ref/plan-template.md, SKILL.md
- BA step 4 criterion check skipped for discovery; template says "Return `CRITERIA: 0`" -> ba/agent.md, plan-template.md
## Verification
No test suite for these docs; reviewed via git diff.
## Deviations
none. Plugin version not bumped (per ANSWERS).
## Skipped (already satisfied)
- Lane L `done` checkpoint before approach/tasks: current 2b/2d order has the design after the checkpoint and says a design is not a user checkpoint.
- Frontmatter "(Dev, Reviewer, more to come)": no longer present; description lists all roles.
## Out of scope
- none
