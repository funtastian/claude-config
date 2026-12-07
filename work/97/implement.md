# Implement #97
## Summary
Named the ~500 changed lines cap (one fresh session) in three existing lines: BA flags a split under Assumptions, Architect estimates lines from tasks and returns the existing `handback` with CONFLICT, slice.md ties it to the lane M rule.
## Behaviors
- BA flags oversize → plan-template.md criteria rule (prompt text, no new test)
- Architect flags oversize via existing handback → architect/agent.md task step
- Slicing ties cap to lane M, not a second limit → po/ref/slice.md
## Verification
node --test roles/ → 115 pass, 0 fail (Architect line trimmed to fit the 9432-char budget)
## Deviations
Not ready.md (#98 edits it). Handback goes through the SM's existing handback path (BA revise); a second one parks the item.
## Out of scope
- BA revise mode is not told how to handle a size conflict (split vs. narrow); SM wiring is unchanged.
