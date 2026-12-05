# #37 Polish BA role and SM wording from the #5 review

Minor points from the #5 review (`work/5/review.md`), none blocking:
- SKILL.md step 2b: the lane L `STATUS: done` bullet checkpoints before the approach and tasks are added (moot once #7 replaces the bridge; check after #7).
- SKILL.md: "verify only plan.md changed and commit it" also runs after `STATUS: questions`, when there is no plan.md. Scope it to `done`.
- `roles/ba/agent.md`: non-blocking findings are dropped instead of reported. Add an `## Out of scope` section to plan.md (or a return line) so the SM files them, like Dev and Reviewer.
- `roles/ba/agent.md` step 4 "every Scope item has a criterion" doesn't fit MODE discovery; plan-template says "Write `CRITERIA: 0`" where it means the return block.
- SKILL.md frontmatter description still says "(Dev, Reviewer, more to come)".

**Done when:** each point is fixed or explicitly declined in the PR.

Found while working on #5.

