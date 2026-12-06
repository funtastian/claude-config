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
node --test hooks/guard.test.js → 1103 pass, 0 fail (baseline 1019 pass; 84 new rows)

## Deviations
none. No existing row changed its decision (all 1019 earlier rows still pass, none edited).

## Knowledge candidates
- Children glob, Wildcard-only part, Loop carry, cdel run: as defined in design.md (seen: hooks/guard.js `childrenBase`, `isWildcardOnly`, `loopArmed`, `cdel`).

## Out of scope
- Plan Findings stay open (`../*`, `/c/*`, cmd `%VAR%` spellings, `*/`, `~/*/`, cmd `del /s *`).
- The deny-scan guard hook blocks Bash commands containing the new deny forms, so scripts had to be written via the file tools.
