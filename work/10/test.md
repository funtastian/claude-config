# Test #10
STATUS: pass
## Trace
| Criterion | Test (file:name) | Coverage | Action |
|---|---|---|---|
| AC1 five roles write section, Explorer/PO don't | roles/structure.test.js: `<role> writes ## Knowledge candidates without asking`, `<role> has no knowledge candidates section` | covered | none |
| AC2 six roles read CONTEXT.md | roles/structure.test.js: `<role> reads CONTEXT.md if it exists` | covered | none |
| AC3 one question after approve, not after changes-requested/parked | `SM collects knowledge candidates once...` + new `SM knowledge step: no question after...` | partial -> covered | added test |
| AC4 dedupe, existing skipped, max 5 | `SM collects knowledge candidates once...` (text) | covered (instruction text only) | none |
| AC5 accepted appended, file created | new SM knowledge step test | covered (text) | added test |
| AC6 keep/reject, no accept leaves CONTEXT.md | new SM knowledge step test | covered (text) | added test |
| AC7 none left, no question | new SM knowledge step test | covered (text) | added test |
| AC8 unattended no question, comment | `SM collects...` + new test | covered (text) | added test |
| AC9 live run on later item | none | n/a (runtime, live check) | listed |
| AC10 transcript shows roles reading CONTEXT.md | none | n/a (runtime, live check) | listed |
## Gaps
- [4] AC3-AC8 are SM runtime behavior; only instruction text is testable → wording regression (added text tests)
## Added tests
- roles/structure.test.js: `SM knowledge step: no question after changes-requested...` → pins negative cases, none-left, unattended, no-accept, create-file wording; red if any is removed
## Failing tests (not committed)
- none
## Checks
- node --test roles/ hooks/ → 329 pass, 0 fail (1 skipped pre-existing)
## Knowledge candidates
- none
## Out of scope
- none
