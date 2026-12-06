# Review #82
VERDICT: changes-requested

Round 3. Scope: the round 2 findings (fixed in 12f4823 with the quoted `for` ... `do` list window `stage.qWin / qHit / qDepth`), plus a fuzz in both directions around the window and 500 KB timing.

## Checks
- `node --test hooks/` (absolute path) → 1146 tests, 1145 pass, 0 fail, 1 skipped (the skip was already there).
- `node --check hooks/guard.js` → syntax ok. The project has no lint or build step.
- `GUARD_SCRIPT=<round 2 guard.js (f5eb25d)> node --test hooks/guard.test.js` → 1115 pass, 10 fail. The 10 failures are exactly the new round 3 allow rows, so they are red without the fix. The 3 new deny rows and the known-limit row already passed on round 2.
- `git diff --numstat BASE...HEAD -- hooks` → guard.test.js +73/-0, and 12f4823 adds +12/-0. No existing row was edited (AC9).
- Probe (scratch `rv82/probe6.js`): 56 Bash cases run on the worktree guard, the round 2 guard and BASE. 48 match the expected result, and 4 of the 8 that don't are pre-existing (BASE denies them too, see Out of scope).
- 500 KB timing (scratch `rv82/time3.js`), 13 hostile inputs: repeated quoted `for`, `for /`, a window kept open over 500 KB of targets, `do` repeated after an armed head (deep qDepth), `for f in /*; do` repeated, `done` repeated, harmless and deny-ending loop runs, a root loop with an echo body repeated, a quoted rm body repeated, many `bash -c` loops, prose `for` before an unquoted loop, and quote toggles around for/do/done → 97–225 ms each. BASE takes 152–220 ms on the same inputs, so the scan stays linear (AC10).

## Spec
- Round 2 finding 1 (a quoted `for` armed a later unquoted loop) → met. The quoted rule no longer sets `stage.forList` (guard.js:786-796). `git commit -m "Fix loop for ~" && for d in build dist; ...`, `echo "for /"; while true; do rm -rf build; ...`, `echo "Cleaning up for ."; ...`, the newline form, and `echo "for /" && bash -c 'while true; do rm -rf build; done'` → allow (round 2: deny).
- Round 2 finding 2 (the quoted carry read the whole script) → mostly met. `bash -c 'cd ~ && for f in build/*; ...'`, `cd "$HOME" &&`, `ls /;`, the wrapped AC5 row (with `;` and with a newline), `echo "waiting for ."; rm -rf dist`, `echo waiting for /; rm -rf build`, `echo "for /"; for d in build; ...`, `echo "for /"; if true; then rm -rf build; fi`, and a root loop followed by a `build` loop → allow. Prose before a non-`for` loop still over-denies, and nesting has a gap (see Findings).
- SM check "real quoted root and home loops must deny" → met for the flat forms: `bash -c` / `sh -c` / `sudo bash -c` / `ssh host` loops over `/*`, `~/*`, `$HOME/*`, `./*`, `*`, `~/.*`, `"/"*`, `$(ls /)`, `build /*`. Also `;do` without a space, multi-line, `if`-wrapped, `while` inside the body, a target loop inside a non-target loop, a prose `for` earlier in the script, `rm -rf --`, `rm -r -f` and `FOR` → deny. A non-target `for` nested inside a target loop → allow (Finding 1).
- AC1-AC10 → still met as in rounds 1 and 2, and the full suite is green.

## Findings
- [Important] hooks/guard.js:791-793: a quoted `do` that closes a window with no target does not count as a nesting level, but its `done` (:794) still decrements `qDepth`. A non-target `for` inside an armed quoted loop therefore disarms the outer body. `bash -c 'for f in /*; do for x in 1 2; do echo "$x"; done; rm -rf "$f"; done'` → allow, but every root entry is deleted (round 2: deny). The unquoted path (:801) counts every `do` and gets this right. → In the `qWin` branch, increment when `stage.qHit || stage.qDepth > 0`. Add this command as a deny row. (confidence 95)
- [Important] hooks/guard.js:790, 795: any quoted `for` word opens the window, including prose. The window then stays open until the next quoted `do` of any loop, so a target word in the prose arms a later `while` / `until` loop in the same quoted script. `bash -c 'echo for /; while true; do rm -rf build; sleep 1; done'` and `bash -c 'echo "Cleaning up for ~"; while read d; do rm -rf "$d"; done < list.txt'` → deny (BASE allow), and so does `bash -c 'echo "for / do"; rm -rf build'`. This is the same over-deny as round 2, inside the quoted script instead of after it. → Count a `for` as a loop head only when its second word after `for` is `in`, and read targets only after that `in`. Words: `for`, NAME, `in`, list. Otherwise close the window. Every list-form loop has that shape, so the deny side is unchanged. Add the two `while` forms as allow rows. (confidence 85)
- Both fixes together were checked on a scratch copy (`rv82/guard_fix.js`, not committed): the whole of guard.test.js passes (1125/1125), and the probe leaves only the 4 pre-existing BASE denies.

## Minor
- hooks/guard.test.js (round 3 block): the round 3 deny rows only cover a target loop nested inside a non-target loop. Add the opposite nesting (a non-target loop inside a target loop) along with Finding 1's fix.

## Knowledge candidates
- Quoted list window: inside a quoted shell call, a `for` word opens a window that the next quoted `do` closes. A target word inside it arms the loop body (`stage.qDepth`) up to the matching quoted `done` (seen: hooks/guard.js:786-796).
- Bare run: a delete run opened by the bare, unquoted command word of its segment. Only bare runs close at a separator. Quoted, aliased or argument-position delete words keep their run open, so they fail closed (seen: hooks/guard.js:727-728, 864-866).
- The for-loop rule is Bash-only: it runs only in clean, non-PowerShell text (seen: design.md:71, guard.js:781, 786).

## Out of scope
- The quoted rm run is not bare, so it never closes and catches any later target in the same stage. These deny on BASE as well: `bash -c 'for f in build/*; do rm -rf "$f"; done; ls /'`, `bash -c 'for f in build/*; do rm -rf "$f"; ls ~; done'`, and `bash -c 'for f in build/*; do rm -rf "$f"; done; for g in /*; do echo "$g"; done'` (hooks/guard.js:727-728).
- `echo "for /" | bash -c 'while read x; do rm -rf build; done'` → deny on BASE as well. The piped-while carry counts the echoed `/` as a pipe target.
- PowerShell tool: quoted `wsl bash -c` for-loops are not checked (the rule is Bash-only by design, design.md:71). Already noted in round 2 as a candidate follow-up issue.
