# Implement #94
## Summary
Slice mode now reads or writes a `## Brief` comment on project-sized epics before slicing. Template (five parts) lives in slice.md.
## Behaviors
- Brief step in slice mode + five-part template → prompt text only, no test (red/green n/a)
## Verification
node --test roles/ → 115 pass, 0 fail
## Deviations
No new brief.md: the template fits in slice.md; stored as an epic comment (GitHub is source of truth).
## Out of scope
- none
