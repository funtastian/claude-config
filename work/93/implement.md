# Implement #93
## Summary
BA prompt and plan template now ask for UX criteria (key flow, states, keyboard, screen-reader basics) as EARS criteria on UI items only; mockup optional, suggested for `frontend-design`, not drawn by the BA. Extends the existing lean.md rule line instead of adding a section.
## Behaviors
- UX criteria asked on UI items only → prompt-text change; checked by `node --test roles/` (no new test: text-only)
## Verification
node --test roles/ -> 115 passed, 0 failed
## Deviations
none
## Out of scope
- none
