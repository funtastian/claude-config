# Review #75 (round 3)
VERDICT: approve

## Checks
- `node --test <worktree>/hooks/` (HEAD suite, HEAD guard) → 902 tests, 901 pass, 0 fail, 1 skipped (the existing skip), 86.5 s. That is 899 from round 2, minus the 2 allow rows that became deny rows, plus 5 deny rows.
- HEAD `hooks/guard.test.js` with `GUARD_SCRIPT=<round-2 guard.js (961cf2a)>` → 5 of 881 fail. They are exactly the 5 new deny rows: `rm -rf $HOME\ Documents`, `rm -rf ~\ x`, `pwsh -c '... $HOME\ x'`, `pwsh -Command '... $HOME\ x'` and `powershell -c '... $env:USERPROFILE\ x'`. So the new rows catch the round-2 hole.
- `git diff 961cf2a HEAD -- hooks/guard.js` → only the 2 removed lines (the comment and the escaped-space rule, old guard.js:673-674). Nothing else in the guard changed.
- Fuzz of home words followed by `\` (scratchpad `rv75r3/fuzz.js`), 960 cases run on round 1 (dd3c23e), round 2 (961cf2a) and HEAD:
  - 8 home words: `~`, `$HOME`, `$home`, `${HOME}`, `$env:USERPROFILE`, `$env:HOME`, `$env:HOMEDRIVE`, `${env:USERPROFILE}`.
  - 15 suffixes: `\`, `\ `, `\ x`, `\ Documents`, `\\ x`, `\\\ x`, `\/ x`, `/\ x`, `\<tab>x`, `\<newline>x`, `\;`, `\ ;`, `\\`, `\build`, `\ x y`.
  - 8 contexts:
    - Bash tool: `rm -rf`, `pwsh -c`, `pwsh -Command`, `powershell -c`, `powershell.exe -NoProfile -Command "..."`, and `pwsh -c 'rm -r -fo ...'`;
    - PowerShell tool: `Remove-Item -Recurse -Force` and `rm -r -fo`.
  - Result: 716 deny on all three guards, 180 went deny → allow → deny (the round-2 hole, now closed), and 64 allow on all three. HEAD matches round 1 in all 960 cases. Every case with a backslash followed by a space or tab denies on HEAD.
- No lint or build is configured (no package.json).

## Spec
- Round 2 Important: the escaped-space exception let `pwsh -c` forms through → fixed. The rule is removed (old guard.js:673-674), and guard.test.js:772-775 adds Bash-tool deny rows for all three forms from the finding. All three deny on HEAD (suite and fuzz).
- The revert adds nothing else. The only change to guard.js is the 2 removed lines. The fuzz shows HEAD is identical to round 1 on all home-word-plus-backslash cases. The round-2 fixes (nested loops, grep clusters, the 24 cap on the stripped word) are untouched, and their rows still pass in the full suite.
- implement.md:27 records the revert accurately.
- AC1-AC10 → met as in rounds 1 and 2. AC5's PowerShell `$HOME\` deny is restored for PowerShell run from the Bash tool.
- Scope creep: none.

## Findings
- none

## Minor
- hooks/guard.test.js:772. `rm -rf $HOME\ Documents` and `rm -rf ~\ x` now deny although plain Bash would delete a sibling path. This is the fail-closed choice round 1 already rated acceptable, and the comment above the rows explains why.
- hooks/guard.js:567-581. Carried over from round 2: an attached `-e` value never marks the pattern as given, so `grep -rl -efoo . | xargs rm -rf` denies. This fails closed and has a test row on purpose.

## Knowledge candidates
- `!ps` in deleteDeny: it means "not the PowerShell tool", not "Bash syntax". PowerShell text run through the Bash tool (`pwsh -c '...'`) is scanned with Bash-tool rules, so any Bash-only exception also applies to nested PowerShell (seen: hooks/guard.js deleteDeny; guard.test.js:772-775).
- Fail closed on ambiguous home words: when one word reads as home in one shell and as a sibling path in another (`$HOME\ x`), the guard denies (seen: guard.test.js:772 comment).

## Out of scope
- Same as round 2: `rm -rf ////` is allowed on BASE and HEAD (no row; GNU preserve-root still stops it). #81 and #82 are already filed.
