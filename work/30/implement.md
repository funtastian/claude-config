# Implement #30
## Summary
`next.js` now lowercases label names (so `Bug`, `Blocked` behave like `bug`, `blocked`) and only counts `#n` directly after "Blocked by" (comma/`and` lists, optional colon) as blockers; `owner/repo#n` and later `#n` on the line are ignored. `labels.js` was already case-insensitive (`missingLabels`, existing test "case-insensitive like GitHub"), so no change there.
## Behaviors
- Case-insensitive labels in next.js → "label names match case-insensitively" (red → green)
- Only numbers directly after Blocked by → "only numbers directly after Blocked by count as blockers" (red → green)
- owner/repo#n not local → "owner/repo#n is never a local blocker" (green on arrival with strict regex; was red before)
- Comma/and lists → "comma and "and" separated lists..." (green on arrival; guards the new regex)
## Verification
`cd roles/sm/skills/sm/scripts && node --test` → 25 pass, 0 fail
## Deviations
none (labels.js unchanged: already met the criterion)
## Out of scope
- none
