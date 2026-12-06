# Review #82
VERDICT: approve

Round 4. This round was narrow: it checked the two round 3 findings, fixed in 613f1ac. One counts a non-target loop nested in an armed quoted body as a nesting level. The other makes a quoted `for` a loop head only in the `for NAME in LIST` form. It also checked that the committed code matches the reviewer's verified scratch copy, re-ran the round 3 probe, ran a new fuzz, and timed 500 KB inputs.

## Checks
- `diff scratchpad/rv82/guard_fix.js hooks/guard.js` → the logic is identical. The only differences are one added comment line (guard.js:790) and `'in'` instead of `"in"` (guard.js:796).
- `node --check hooks/guard.js` → syntax ok. The project has no lint or build step.
- `node --test hooks/` (absolute path) → 1150 tests, 1149 pass, 0 fail, 1 skipped (the skip was already there).
- `GUARD_SCRIPT=<round 3 guard.js (00e67f7)> node --test hooks/guard.test.js` → 1125 pass, 4 fail. The 4 failures are exactly the new round 4 rows: 1 deny and 3 allow. All four are red without the fix.
- `git diff --numstat BASE...HEAD -- hooks` → guard.test.js +77/-0. No existing row was edited (AC9).
- Round 3 probe (scratch `rv82/probe6.js`), 56 cases → 52 ok, the same result as the scratch copy. The 4 that don't match are all pre-existing, because BASE denies them too (see Out of scope). The two round 3 findings' `while` forms and `echo "for / do"` now allow.
- Round 4 fuzz (scratch `rv82/probe7.js`), 777 cases → 0 misses. It covers 6 targets × 8 head spellings × 4 body nestings × 4 shells:
  - Targets: `/*`, `~/*`, `$HOME/*`, `./*`, `*`, `"/"*`.
  - Heads: `;do`, extra spaces, upper case, a newline before `do`, a newline before `in`, the target first or last in the list.
  - Bodies: a non-target `for`, `while` or `if` nested before the rm.
  - Shells: `bash -c`, `sh -c`, `sudo bash -c`, `ssh host`.
  - Plus 9 allow cases: prose `for` / `for ~ in a` before `while` / `until`, `echo "for f in /"`, nested loops inside a `build/*` loop, a root echo loop followed by a while, and `for f; do`.
  - BASE misses 768 of the 777, so the fuzz really exercises the change.
- 500 KB timing (scratch `rv82/time3.js` with 13 inputs, and `rv82/time4.js` with 6 new inputs for the `qPos` path and the armed nesting path) → 79–209 ms each. BASE takes 135–196 ms on the same inputs, so the scan stays linear (AC10).

## Spec
- Round 3 Finding 1 (a nested non-target loop disarmed the outer body) → met. guard.js:793 now increments when `qHit || qDepth > 0`. `bash -c 'for f in /*; do for x in 1 2; do echo "$x"; done; rm -rf "$f"; done'` → deny, and it has a test row (guard.test.js round 3 deny table). The `while` and `if` nestings also deny (fuzz).
- Round 3 Finding 2 (a prose `for` opened the quoted window) → met. guard.js:791 and :796 count words after `for`: the window closes if the second word isn't `in`, and targets are read only after it. The two `while` forms and `echo "for / do"` → allow, with test rows. Every list-form deny still denies (fuzz, 0 misses).
- Round 3 Minor (opposite nesting row) → met by the same new deny row.
- AC1-AC10 → still met as in rounds 1-3, and the full suite is green.

## Findings
none

## Minor
none

## Knowledge candidates
- Quoted loop head: inside a quoted shell call, a `for` counts as a loop head only in the `for NAME in LIST` form. Its list window closes at the next quoted `do`. A target word in the list arms the body (`stage.qDepth`), and nested `do`/`done` pairs keep it armed (seen: hooks/guard.js:786-797).
- Guard self-block: the deny hook also scans the reviewer's and implementer's own Bash heredocs, so probe scripts that contain deny forms have to be written with the file tools (seen: work/82/implement.md Out of scope, and again in this review).

## Out of scope
- The quoted rm run is not bare, so it never closes and catches any later target in the same stage. These deny on BASE as well: `bash -c 'for f in build/*; do rm -rf "$f"; done; ls /'`, `bash -c 'for f in build/*; do rm -rf "$f"; ls ~; done'`, and `bash -c 'for f in build/*; do rm -rf "$f"; done; for g in /*; do echo "$g"; done'` (hooks/guard.js:727-728).
- `echo "for /" | bash -c 'while read x; do rm -rf build; done'` → deny on BASE as well. The piped-while carry counts the echoed `/` as a pipe target.
- PowerShell tool: quoted `wsl bash -c` for-loops are not checked (the rule is Bash-only by design, design.md:71). Already noted in round 2 as a candidate follow-up issue.
