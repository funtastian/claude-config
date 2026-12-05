# Implement #29
## Summary
`next.js` now skips issues labelled `epic`; `labels.js` creates the `epic` label (ededed, "Tracker, not a work item"); SM skill step 0 mentions the skip.
## Behaviors
- next.js never picks an `epic` issue → next.test.js skip-label loop, `epic` case (tests edited first; red run output not captured, then green)
- labels.js standard set includes `epic` → labels.test.js "standard set covers ..." (same)
## Verification
cd roles/sm/skills/sm/scripts && node --test → 21 pass, 0 fail
## Deviations
none (labelling #1 on GitHub is left to the SM after merge, per ANSWERS)
## Out of scope
- none
