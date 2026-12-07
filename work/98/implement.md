# Implement #98
## Summary
New standard label `human-step`; `next.js` takes an optional `unattended` argument (passed by the SM) and then skips labelled items; ready checklist and SM skill say so.
## Behaviors
- labels.js creates `human-step` → labels.test.js "standard set" (red → green)
- unattended skips human-step → "unattended skips human-step and picks the next ranked item" (red → green)
- unattended, only labelled → "unattended with only human-step items gives BACKLOG EMPTY" (red → green)
- attended picks it → "attended still picks human-step" (green)
## Verification
node --test roles/ → 118 passed, 0 failed
## Deviations
none. The red run output was not captured (filter error), the tests were written before the code.
## Knowledge candidates
- human-step: label for items with a step only the user can do; unattended `next` skips it (seen: ready.md, next.js)
## Out of scope
- SM step 1a files items with `ready` without the PO checklist, so they never get `human-step` (plan Findings).
