# Implement #116
## Summary
Only blocking findings (Critical or Important) cause a fix round; maintainability/smell/lean problems go to Out of scope, Minor notes and Tester gaps under 7 stay as notes. SM step 8 files findings with a milestone by rule.

## Behaviors
- Reviewer: maintainability not Important, approve despite Minor/Out of scope (AC1-3) → structure.test.js "findings become issues" (rule-text test)
- Dev round 2 leaves Minor and gaps <7 (AC4) → same test
- SM step 8 skips Minor/gaps <7, milestone rule, step 9 names issues without milestone, retro via step 8 (AC5-10) → same test

## Verification
node --test roles/ → 122 passed, 0 failed
node --test hooks/ → see report

## Deviations
Tests are text checks on the rule files, as the plan prescribes; written together with the edits, not strictly red first.

## Out of scope
- PO and SM request-in-words issues get no milestone (already in plan Findings).
