# Test #98
STATUS: pass
## Trace
| Criterion | Test (file:name) | Coverage | Action |
|---|---|---|---|
| AC1 label setup creates human-step, lists it, not twice | labels.test.js: "run creates human-step when only it is missing and lists it; a rerun does not" (plus existing "a second run creates nothing") | covered | added test |
| AC2 unattended skips top-ranked human-step | next.test.js: "unattended skips human-step and picks the next ranked item" | covered | none |
| AC3 unattended, all human-step -> BACKLOG EMPTY | next.test.js: "unattended with only human-step items gives BACKLOG EMPTY" | covered | none |
| AC4 attended picks human-step | next.test.js: "attended still picks human-step" | covered | none |
| AC5 ready checklist names label, when, example | structure.test.js: "PO ready checklist names human-step..." | covered | added test |
| AC6 SM skill: human-step skipped, unattended only | structure.test.js: "SM skill says next skips human-step in unattended runs only" | covered | added test |
| AC7 next suite passes incl. AC2-4 | next.test.js whole file | covered | none |
## Gaps
- [3] SM step 1a files items without the PO checklist, so no label (plan finding) → listed only
## Added tests
- labels.test.js: run creates human-step when only missing, lists it; rerun creates nothing → red if label dropped from STANDARD or listing changes
- structure.test.js: PO ready checklist → red if label, rule or example removed from ready.md
- structure.test.js: SM skill → red if "unattended only" wording for human-step is removed
## Failing tests (not committed)
- none
## Checks
- node --test roles/structure.test.js roles/sm/skills/sm/scripts/ roles/po/scripts/ → 119 pass, 0 fail
- node --test hooks/guard.test.js → 1572 pass (slow, ~154s)
- node --test hooks roles/release (excluding guard, which hit my timeout) → rest passed
## Out of scope
- SM step 1a files `ready` items without the human-step label (plan finding)
