# Implement #10
## Summary
BA, Architect, Dev, Tester and Reviewer now note `## Knowledge candidates` in their phase file without asking. All six non-PO roles read CONTEXT.md if it exists. New SM step 5b collects, dedupes, caps at 5, asks one accept/keep/reject question after approve and appends accepted entries to CONTEXT.md; unattended it keeps all and comments them on the issue.
## Behaviors
- Five roles write Knowledge candidates, never ask → `<role> writes ## Knowledge candidates without asking` (red → green)
- Explorer and PO have none → `<role> has no knowledge candidates section`
- Six roles read CONTEXT.md if it exists → `<role> reads CONTEXT.md if it exists` (tester and reviewer red → green)
- SM step 5b (after approve, before PR; dedupe, max 5, one question, accept/keep/reject, unattended comment) → `SM collects knowledge candidates once after approve, before the PR` (red → green)
## Verification
node --test roles/ hooks/ → 328 pass, 0 fail
## Deviations
- Architect's `## Terms` section renamed to `## Knowledge candidates` (plan assumption: no second list). Architect text kept short to stay under the existing 9432-char budget test.
- No plugin version bump (per ANSWERS).
- AC3 to AC10 are SM runtime behavior; only the instruction text is tested. AC9/AC10 are the live check on a later item.
## Knowledge candidates
- Knowledge candidate: a project term or rule a role notes in its phase file for the user to accept, keep or reject (seen: work/10/plan.md)
## Out of scope
- none
