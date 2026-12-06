# Implement #75
## Summary
Closed the remaining missed delete forms in `hooks/guard.js`: dd line continuation, home spellings with a trailing separator, `$env:HOME`, drive root `*.*`, the pipe carry into a `while` loop body, and the #73 grep edge forms (regex groups and starred classes, attached or empty `-e`/`--regexp`, pattern files). `stage.del` stays a known limit (rows only).

## Behaviors
- dd split by `\` + LF or CRLF is one line → "dd continuation" deny rows, allow rows AC4 (red → green)
- `$HOME\`, `${HOME}\`, `$HOME/`, `~\`, `$env:USERPROFILE\`, `$env:HOMEDRIVE\`, `$env:HOME`, `${env:HOME}` are targets; `\build` forms stay allowed → AC5/AC6 rows (red → green)
- `C:\*.*`, `C:/*.*`, `d:\*.*` are drive roots → AC5 rows (red → green)
- `while` loop fed by a pipe with a target hands it to rm/Remove-Item up to `done` (one line, multi-line, nested depth); filtered `.` and `echo build` stay allowed → AC1/AC2 rows; old #73 known-limit row now denies (red → green)
- grep regex: quoted `(` or `{` is no filter; a starred/`?` bracket class is no atom → AC7 rows (red → green)
- grep: `--regexp=`/`-e` with empty value or empty quote, `-f`, `--file`, clusters ending in `e`/`f` → AC8 rows (red → green)
- stage.del forms: known-limit allow rows pointing to a follow-up issue → AC9 rows
- 500 KB timing rows for dd continuation, loop body, home trailing separator, attached grep, long space run → AC10

## Verification
`node --test hooks/` → round 2: 899 tests, 898 pass, 0 fail, 1 skipped (pre-existing skip), duration 76.9 s; every 500 KB row under 200 ms.

## Deviations
- isTarget length cap raised 16 → 24 (`$env:USERPROFILE\` is 17 chars); no other word reaches a target.
- Loop carry is only active in clean Bash text; unclean text already carries any earlier target.
- Timing rows for attached grep use `;`-joined statements: a chain of `| xargs rm -rf;` repeats denies today anyway (an `xargs rm` run is not bare and stays open across `;`).

## Review round 2
- Nested loop after do/then (Important) -> fixed: `do` (+1, armed by the piped while head) and `done` (-1) are counted at command position; 4 deny rows (3 reviewed forms + double nesting) and 1 allow row (rm after the loop closes).
- Attached grep value in a cluster (Important) -> fixed: the cluster stops at the first e/f; f = no filter, e = empty rest takes next word, else the rest is judged and never sets the pattern flag; rows `-fpats`, `-ex*`, `-lfpats`, `-efoo` deny.
- AC9 comments (Important) -> fixed: rows and block comment point to #81.
- `$HOME\ Documents` escaped space (Minor) -> added in round 2, REVERTED in round 3 (review: it let `pwsh -c '... $HOME\ x'` through from the Bash tool). Exception removed from guard.js; `$HOME\ Documents` and `~\ x` deny again; added deny rows for `pwsh -c`, `pwsh -Command`, `powershell -c` forms.
- 24 cap (Minor) -> fixed: cap applies to the word without trailing separators; deny row with 12 backslashes.
- `find | sort | while read` deny -> kept, consistent with #73.

## Knowledge candidates
- loop carry (`loopDepth`): a `while` fed by a pipe with a target gives that target to every rm/Remove-Item until its `done` (seen: guard deleteDeny, #75)
- known limit rows: test rows asserting an unwanted allow with a comment pointing to the follow-up (seen: guard.test.js #75 block)

## Out of scope
- `stage.del` forms (`find . -name x | xargs dirname rm | xargs rm -rf`, the PowerShell `-OutVariable del` form): known-limit rows added; needs a follow-up issue and a command-word model.
- `rm -rf ~/*`, `$HOME/*`, `$HOME\*`, `./*` stay allowed (guard.js TARGETS/isTarget): the home or current folder contents can be wiped.
- `for f in /*; do rm -rf "$f"; done` stays allowed: loop is not piped.
- cmd `del /s /q C:\*.*` stays allowed: `del` is only read with PowerShell switches.
- `$env:SystemDrive` is not a target.
- A chain such as `grep ... | xargs rm -rf; grep ... .` denies because the xargs rm run stays open across `;` (guard.js onWord/bare): conservative, pre-existing.
