# Review #82
VERDICT: changes-requested

Round 2. Scope: the round 1 findings (fixed in f5eb25d) and a new fuzz in both directions around both changes.

## Checks
- `node --test hooks/` (absolute path) → 1132 tests, 1131 pass, 0 fail, 1 skipped (the skip was already there).
- `node --check hooks/guard.js` → syntax ok. The project has no lint or build step.
- `GUARD_SCRIPT=<round 1 guard.js (aa47eac)> node --test hooks/guard.test.js` → 1105 pass, 6 fail. The 6 failures are exactly the round 2 rows (3 PowerShell `del` allow rows, 3 quoted for-loop deny rows), so these rows are red without the fix.
- `git diff --numstat BASE...HEAD -- hooks` → guard.test.js +61/-0. No existing row was edited (AC9).
- Probe: 95 cases run on the worktree guard, the round 1 guard and BASE (scratch `probe4.js`, `probe5.js`). Results are under Spec and Findings.
- 500 KB timing (scratch `time2.js`): 13 hostile inputs (quoted `for` repeated, quoted `for /` repeated, quoted loops repeated, a quoted loop body repeated, many `bash -c` loops, alternating quoted `for`, `echo "for /";` repeated, bare `del foo.txt;` repeated, `del /s` repeated, `del` + 500 KB of `;`, non-bare `cmd /c del x &` repeated) → 95–244 ms each. BASE takes 143–213 ms on the same inputs, so the scan stays linear.

## Spec
- Round 1 finding 1 (a bare `cdel` run must close at a separator) → met. guard.js:858. `del foo.txt; cmd /c dir /s C:\`, `del foo.txt; xcopy /s src C:\`, `del /s foo.txt; Get-ChildItem C:\`, the newline, `|` and `&&` forms → allow (round 1: deny). Every cmd `del /s` deny still holds: bare, `cmd /c`, quoted, after `&`, after an earlier `del foo;`, backtick line continuation, both tools.
- Round 1 finding 2 (a for-loop inside a quoted shell call) → deny side met. guard.js:735, 786-788. `bash -c`, `bash -lc`, `sudo bash -c`, `wsl -e bash -c` and `ssh host` loops over `/*`, `~/*`, `$HOME/*`, `./*`, `*` and `~/.*` → deny. Multi-line, `if`-wrapped and `"/"*` forms also deny. The allow side is wrong: see both Findings.
- SM check "a quoted `for` must not make ordinary quoted loops deny": `bash -c 'for f in build/*; do rm -rf "$f"; done'` (and the double-quoted, `*.log`, `~/tmp/*`, `$HOME/tmp/*`, `./dist/*`, `a b`, `build dist` and `1 2 3` forms) → allow. Other ordinary forms now deny; see Findings.
- AC1-AC10 → still met as in round 1; the full suite is green.
- AC5 ("a Bash for-loop with no target in its list ... is allowed") → wrong for quoted loops and for loops after a quoted `for` word (Findings).

## Findings
- [Important] hooks/guard.js:786-788 with :851: the quoted `for` word sets `stage.forList`, and that is the flag the unquoted separator path at :851 reads to arm the loop carry. Any quoted `for` with a target word anywhere in its stage, even plain prose in `echo` or a commit message, arms the next unquoted `do`. Every `rm -rf` in that later loop then denies. Verified (worktree deny; round 1 and BASE allow): `git commit -m "Fix loop for ~" && for d in build dist; do rm -rf "$d"; done`, `echo "for /"; for d in build dist; do rm -rf "$d"; done`, `echo "for /"; while true; do rm -rf build; sleep 1; done`, `echo "Cleaning up for ."; for d in build dist; do rm -rf "$d"; done`, and the newline form. → Give the quoted rule its own flag (for example `stage.qFor`), read only by the quoted carry at :735, so :851 only sees unquoted `for` heads. Add Bash allow rows for the commit-message and `while` forms above. (confidence 90)
- [Important] hooks/guard.js:734-735: the quoted carry tests `stageReaches(stage)`, so a target anywhere in the quoted script counts, not only one in the `for` list. Design and plan (plan.md:17) arm a loop only when its word list holds a target. Verified (worktree deny; round 1 and BASE allow): `bash -c 'cd ~ && for f in build/*; do rm -rf "$f"; done'`, `bash -c 'cd "$HOME" && for f in build/*; do rm -rf "$f"; done'`, `bash -c 'ls /; for f in build/*; do rm -rf "$f"; done'`, and `bash -c 'for f in /*; do echo "$f"; done; rm -rf build'` (the AC5 allow row wrapped in `bash -c`). Even `bash -c 'echo "waiting for ."; rm -rf dist'`, which has no loop at all, denies. The same scripts without the `for` word (`bash -c 'cd ~ && rm -rf build'`, `bash -c 'ls /; rm -rf build'`) allow. → Open a list window at a quoted `for` word and close it at the next quoted `do` word. Only `isTarget` words read inside that window set the quoted flag from the first finding, and :735 tests that flag instead of `stageReaches(stage)`. Add allow rows for the `cd ~ &&`, `ls /;` and wrapped AC5 forms. One flag fixes both findings. (confidence 80)

## Minor
- hooks/guard.js:735: `bash -c 'for f in /*; do 'rm' -rf "$f"; done'` → allow, because the split quoting reads `rm` outside quotes. This is adversarial quoting, not an ordinary command; a tagged known-limit row would document it.
- hooks/guard.js:729-732, 858: a non-bare cmd `del` run stays open across `&` by the existing fail-closed rule, so `cmd /c del foo.txt & cmd /c dir /s C:\` (Bash) → deny (BASE allow). This matches the rd run's behavior and is rare.

## Knowledge candidates
- Bare run: a delete run opened by the bare, unquoted command word of its segment. Only bare runs close at a separator; quoted, aliased or argument-position delete words keep their run open (fail closed) (seen: hooks/guard.js:727-728, 856-858).
- Quoted shell call is one stage: separators inside quotes are not read, so a whole `bash -c '...'` script is judged as one pipeline stage (seen: hooks/guard.js:787 comment).
- The for-loop rule is Bash-only: it runs only in clean, non-PowerShell text (seen: design.md:71, guard.js:781, 786).

## Out of scope
- `bash -c 'for f in build/*; do rm -rf "$f"; done; ls /'` and the same with a newline and `ls ~` after the closing quote → deny on BASE as well. The quoted rm run is not bare, so it never closes and catches a later target (hooks/guard.js:727-728).
- PowerShell tool: `wsl bash -c 'for f in /*; do rm -rf "$f"; done'` and `bash -c 'for f in ~/*; do rm -rf "$f"; done'` → allow, because the for-loop rule is Bash-only by design (design.md:71). `wsl bash -c 'rm -rf ~/*'` from PowerShell is denied. Candidate follow-up issue.
- `printf "%s\n" "for /"; for d in build; do rm -rf "$d"; done` → deny on BASE as well (cause not traced).
