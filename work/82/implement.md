# Implement #82
## Summary
The guard's delete scan now treats children globs (`~/*`, `$HOME/.*`, `./*`, `/.*`, `C:\.*`, wildcard-only words like `.*` and `*.*`) and `$env:SystemDrive` as delete targets. A Bash `for` loop whose list holds a target denies a recursive force rm in its body, and cmd `del` / `erase` with `/s` and a drive root is denied. All in `hooks/guard.js`; rows in a new #82 block at the end of `hooks/guard.test.js`.

## Behaviors
- Children globs of home, `.`, root, drive root and `$env:SystemDrive`, and wildcard-only words → #82 block deny rows (red → green); subfolder and name-filtered globs stay allow rows.
- `${HOME}/*` and `${env:USERPROFILE}\*` join with their glob tail → deny rows.
- `$env:SystemDrive` in all spellings → deny rows; `$env:SystemDrive\temp\build` allow.
- Bash `for` loop (also after do / then / else) with a target list → deny rows; no target or no rm in body → allow rows.
- cmd `del` / `erase` `/s` + drive root, both tools → deny rows; `del /s` on a subfolder and `del` without `/s` → allow rows.
- 500 KB timing rows for each new check (all under 210 ms).

## Verification
node --test hooks/ → 1146 tests, 1145 pass, 0 fail, 1 skipped (pre-existing)

## Deviations
none after round 2 (round 1 had skipped design task 8's separator close for a bare `cdel` run; fixed). No existing row changed its decision.

## Review round 2
- [Important] bare `cdel` run never closed at a separator -> fixed (reset next to rm / ri in guard.js; PowerShell allow rows added).
- [Important] quoted for-loop (`bash -c`, `wsl bash -c`) slipped past -> fixed (a `for` word inside quotes in clean non-ps text sets stage.forList; rm / ri in the same quoted stage takes the target when the stage reaches; deny rows for `/*`, `~/*`, wsl form; allow rows for `build/*` and echo body).
- Minor Deviations line -> corrected.

## Review round 3
- [Important] quoted `for` word in prose armed a later unquoted loop -> fixed: the quoted rule no longer touches stage.forList; it uses its own state (stage.qWin / qHit / qDepth), read only by the quoted carry. Allow rows for commit-message, echo, while and newline forms.
- [Important] quoted carry tested the whole quoted script -> fixed: a quoted `for` opens a list window closed by the next quoted `do`; a target inside it arms the body up to its matching quoted `done` (nesting counted). Allow rows for `cd ~ &&`, `ls /;`, wrapped AC5 and `echo "waiting for ."`; deny rows for real quoted loops (incl. nested, if-wrapped).
- Minor split-quote `'rm'` form -> added as a labelled known-limit allow row. Other minors untouched.

## Knowledge candidates
- Children glob, Wildcard-only part, Loop carry, cdel run: as defined in design.md (seen: hooks/guard.js `childrenBase`, `isWildcardOnly`, `loopArmed`, `cdel`).

## Out of scope
- Plan Findings stay open (`../*`, `/c/*`, cmd `%VAR%` spellings, `*/`, `~/*/`, cmd `del /s *`).
- The deny-scan guard hook blocks Bash commands containing the new deny forms, so scripts had to be written via the file tools.

## Review round 4 (round 3 findings)
- Important, nested non-target loop disarmed the outer quoted body → fixed: qWin branch increments when `qHit || qDepth > 0`; deny row added (target loop containing a non-target loop).
- Important, prose `for` opened the quoted window → fixed: a quoted `for` is a loop head only when its second word is `in`, targets read only after it; three allow rows added (two `while` forms, `echo "for / do"`).
- Minor, opposite nesting row → covered by the new deny row.
- Verification: `node --test hooks/` → 1150 tests, 1149 pass, 0 fail, 1 skipped (pre-existing).
