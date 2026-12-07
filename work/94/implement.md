# Implement #94
## Summary
Slice mode now reads or writes a `## Brief` comment on project-sized epics before slicing. Template (five parts) lives in slice.md.
## Behaviors
- Brief step in slice mode + five-part template → prompt text only, no test (red/green n/a)
## Verification
node --test roles/ → 115 pass, 0 fail
## Deviations
No new brief.md: the template fits in slice.md; stored as an epic comment (GitHub is source of truth).
## Review round 2
- Important (false BA hand-off claim) → fixed: dropped it; PO copies the bounding goal/non-goal lines plus `Parent: #<epic>` into each child body.
- Minor (how in two places) → fixed: agent.md now points to slice.md.
- Minor (invented scope) → fixed: anything not in epic or comments is marked an assumption.
## Out of scope
- none
