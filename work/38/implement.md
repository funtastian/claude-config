# Implement #38
## Summary
Added a short **Resume** paragraph at the top of SM step 2b: existing plan.md skips the BA; a `needs-you` item parked after BA questions takes answers from the repo owner's latest comment after the park comment and re-dispatches the BA with ANSWERS.
## Behaviors
- SKILL.md states both resume rules → `SM resume rules: ...` in roles/structure.test.js (red → green)
## Verification
node --test roles/ → 106 passed, 0 failed
## Deviations
none. "Continues without asking again" is behavioral and deferred (only the wording "do not ask again" is asserted). Plugin version not bumped, per ANSWERS.
## Out of scope
- none
