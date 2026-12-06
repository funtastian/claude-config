# Review #75 (round 2)
VERDICT: changes-requested

## Checks
- `node --test <worktree>/hooks/` (HEAD suite, HEAD guard) → 899 tests, 898 pass, 0 fail, 1 skipped (the existing skip), 72.6 s
- BASE `hooks/guard.test.js` with `GUARD_SCRIPT=<HEAD guard.js>` → only one failure: the #73 loop-body allow row that AC1 flips on purpose. No other BASE row changes its decision.
- HEAD `hooks/guard.test.js` with `GUARD_SCRIPT=<round-1 guard.js (dd3c23e)>` → 10 of 878 fail, and they are exactly the new round-2 rows: 4 nested-loop deny rows, `-fpats`, `-ex*` and `-rlfpats` deny rows, the 12-backslash `$env:USERPROFILE` deny row, and the `$HOME\ Documents` and `~\ x` allow rows. The new rows test what they claim to test.
- Probe set of 100 commands (scratchpad `rv75r2/probe.js`, `probe2.js`), run on BASE, round 1 and HEAD:
  - Loop carry, deny direction. All of these deny: the three nested forms from round 1; multi-line nesting; double nesting; two inner loops in a row; inner `until`, `select` and `for ((;;))` loops; an inner loop piped to `cat`; `[ -n "$f" ]` and `&& true` inside the head; `echo do` and `echo done` inside the body; a second piped loop after the first one closes.
  - Loop carry, allow direction. All of these allow: `for f in build/*; do rm -rf "$f"; done`; a nested `for` over `build/*`; `while read f; do rm -rf "$f"; done < list.txt`; multi-line `for`; `ls build | while ...`; `echo build | while ...`; `find . -name '*.bak' | while ...`; `cat list | while ...` with a nested loop; `git ls-files -d | while ...`; `for d in */; do (cd "$d" && rm -rf node_modules); done`; `rm -rf build` or a `for f in build/*` loop after a carried loop closes (on the same line, on a new line, or after `&&`); stray `do;` and `done;` at the top level.
  - Grep clusters, deny direction: `-fpats`, `-rlfpats`, `-ex*`, `-rlex*`, `-ex?`, `-Eex?`, `-e.`, `-e^`, `-rle''`, `-rle ""`, `-rle 'x*'`, `-rlf pats`, `-rlv -fpats`, `-e'.*'`, `-efoo .`.
  - Grep clusters, allow direction: `-rli`, `-rlw`, `-rlF`, `-rlm1`, `-rle foo`, `-rlie foo`, `-efoo src`, `-efoo -e bar src`, `-rlZ ... xargs -0`, `--include=*.tmp`, `-rlE "foo|bar" src`.
  - `grep -rl -ief pats foo .` went from deny in round 1 to allow on HEAD. That is correct: in GNU grep, `-ief` means `-i -e f`, and `f` is a filter.
- 500 KB timing probes on HEAD (scratchpad `rv75r2/timing.js`), 90-172 ms each:
  - loop counting: 500 KB of `do`; `for g in a; do :; done;` pairs; 15K-deep nesting followed by an rm; 500 KB of `done;` at depth 0;
  - grep clusters: repeated `-rlex*` and `-rlfpats`; one 500 KB attached `-e` value; a 500 KB cluster with no `e`;
  - home words: repeated `$HOME\ `; `$HOME` followed by 500 KB of backslashes and ` x`; `$env:USERPROFILE` followed by 500 KB of backslashes; repeated `$env:USERPROFILE\\\ `; a word of 250 KB of letters plus 250 KB of slashes.
  - Everything stays linear.
- No lint or build is configured (no package.json).

## Spec
- Round 1, nested loop depth → fixed (guard.js:684-686, :747). `do` and `done` are counted at command position. The three reviewed forms and double nesting deny, and ordinary `for`/`while` loops still allow (see Checks).
- Round 1, grep cluster stops at `e`/`f` → fixed (guard.js:567-581). `-fpats`, `-ex*` and `-rlfpats` deny; attached filter patterns such as `-efoo src` allow.
- Round 1, AC9 comments → fixed (guard.test.js:775-777 point to #81).
- Round 1 Minor, 24 cap on the stripped word → fixed (guard.js:403-407). 9, 12 and 40 backslashes and 30 slashes after `$env:USERPROFILE` deny; long non-home words with trailing slashes still allow.
- Round 1 Minor, `$HOME\ Documents` escaped space → done for plain Bash, but it opens a hole for PowerShell run from the Bash tool (see Findings).
- AC1-AC10 → met as in round 1. AC5's PowerShell `$HOME\` is now allowed again when PowerShell runs from the Bash tool and a word follows it (Findings).
- Scope creep: none.

## Findings
- [Important] hooks/guard.js:674. The escaped-space exception applies to every non-PowerShell scan: `!ps` means the Bash tool, not Bash syntax. PowerShell text that runs from the Bash tool is still read in that mode, and the suite treats that path as in scope (guard.test.js:424, :486, :506 are Bash-tool `pwsh -c` deny rows). So these are allowed on HEAD although round 1 denied them:
  - `pwsh -c 'Remove-Item -Recurse -Force $HOME\ x'`
  - `pwsh -Command 'Remove-Item -Recurse -Force $HOME\ x'`
  - `powershell -c 'Remove-Item -Recurse -Force $env:USERPROFILE\ x'`

  In PowerShell, `$HOME\` and `x` are two separate path arguments, so each of these deletes the home folder. On this Windows setup the Bash tool is Git Bash, which makes calling `powershell -c` from it a realistic path.

  Limiting the rule to `clean && quote === null` does not work: a scratch copy shows that `rm -rf $HOME\ Documents` is not clean text, so the plain-Bash allow rows would go back to deny.

  → Fix: drop the escaped-space rule (guard.js:673-674) and its two allow rows. That restores round 1's fail-closed behavior, which round 1 rated Minor and acceptable. Add Bash-tool deny rows for the three commands above. (confidence 85)

## Minor
- hooks/guard.js:567-581. An attached `-e` value never marks the pattern as given, so the next operand is read as the pattern. `grep -rl -efoo . | xargs rm -rf` therefore still denies (the `.` is taken as the pattern). This fails closed and the change keeps it on purpose, with a test row.

## Knowledge candidates
- `!ps` in deleteDeny: it means "not the PowerShell tool", not "Bash syntax". PowerShell text run through the Bash tool (`pwsh -c '...'`) is scanned with Bash-tool rules, so any Bash-only exception also applies to nested PowerShell (seen: hooks/guard.js:674, guard.test.js:424).
- Loop body counting: the carry starts when a piped `while` head ends with a target (`loopArmed`). The next `do` at command position opens depth 1, every later `do` adds one, and every `done` subtracts one (seen: hooks/guard.js:684-686, :747).

## Out of scope
- `rm -rf ////` (repeated slashes for the root) is allowed on BASE and HEAD. GNU rm's preserve-root check still stops it at run time, but the guard has no row for it. Not covered by #82 as filed.
- `for x in a; do find / -name x | while read f; do echo; done; done; rm -rf build` denies on BASE and HEAD. A find run that opens after `do` is not bare, so it stays open across separators. This fails closed and is not new.
- #81 (stage.del) and #82 (globs under home, root and the current folder, loops over the root, `del /s C:\*.*`, `$env:SystemDrive`) are already filed.
