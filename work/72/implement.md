# Implement #72
## Summary
The guard's delete scan now covers `find -delete`, `find -exec rm`, pipeline carry into rm/Remove-Item, `ri`/`del`/`erase`, en/em dash and horizontal-bar parameters, `${HOME}`, and the `C:\\`/`C:\.`/`C:\*` drive-root spellings. The `dd` rule is a linear one-pass function instead of a quadratic regex. All new test rows sit in their own `#72` block at the end of guard.test.js.

## Behaviors
All rows red first (41 failing), then green after the guard.js change (done as one batch, not one slice per task).
- find -delete with target denied; harmless find allowed (AC1, AC3) → table rows "find / -delete" etc.
- find -exec rm and xargs rm carry (AC2, AC3) → rows "find / -exec rm -rf {} +", "echo / | xargs rm -rf", `|&`, `||`, `&&` two-way rows
- ps dashes (AC4), `${HOME}` (AC5), Remove-Item pipeline carry (AC6), drive-root spellings (AC7), ri/del/erase (AC8) → matching table rows
- Timing (AC9) → scanTimed rows for dd x, find build -delete, echo build | xargs rm -rf, Get-Item x | Remove-Item, del -Recurse -Force x (500 KB, < 2 s). Old dd regex took 51 s on the 500 KB `dd x ` input, new 0.17 s.
- dd equivalence rows (newline, uppercase, `add of=`).

## Verification
node --test hooks/guard.test.js → 520 passed, 0 failed (446 before)

## Deviations
none (all 10 tasks followed; task 10 comments updated in the header and the delete-scan block).

## Knowledge candidates
- Target set, Remove-Item aliases, Accepted S5 deviations, Pipeline carry, Find run: as listed in plan.md/design.md (seen: hooks/guard.js delete scan, #72)

## Out of scope
- Plan Findings stay as listed (rm -rf ~/*, cmd del /s, Get-ChildItem -Recurse | Remove-Item -Force, find -exec rm without -r, find -delete without start path).
