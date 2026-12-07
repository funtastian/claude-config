# Implement #96
## Summary
Added SM step 11, a short epic retrospective run by the SM itself when the last child of an epic is merged. Round 2: README line removed.
## Behaviors
- Trigger plus four review points plus follow-ups via step 8, one epic comment → prompt text only, no test (lane S)
## Verification
node --test roles/ → 115 pass, 0 fail
## Deviations
none (no new role, no ref file, no version bump)
## Review round 2
- Trigger undefined → fixed: runs from step 0 housekeeping, updates default branch first
- Not idempotent → fixed: skips if epic has a `## Retro` comment; closes epic after
- README line → fixed: deleted
- Minor duplicate "nothing is fixed here" → fixed
## Out of scope
- none
