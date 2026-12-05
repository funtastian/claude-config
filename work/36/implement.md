# Implement #36
## Summary
SM step 3 hardcoded lane S in status.md and the "Started" comment. Both now use the lane picked in step 2.
## Behaviors
- status.md template and Started comment use the step 2 lane → doc-only change, no test runner (n/a)
## Verification
grep of lines 94 and 99 in roles/sm/skills/sm/SKILL.md shows `<lane from step 2>` → ok
## Deviations
none (plugin version not bumped, per instruction)
## Out of scope
- none
