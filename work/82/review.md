# Review #82
VERDICT: changes-requested

## Checks
- `node --test hooks/` → 1124 tests, 1123 pass, 0 fail, 1 skipped (the skip was already there).
- `node --check hooks/guard.js` → syntax ok. The project has no lint or build step.
- `GUARD_SCRIPT=<BASE guard.js> node --test hooks/guard.test.js` → 1046 pass, 57 fail. Every failure is a new #82 deny row or deny timing row, so the regression rows really are red without the fix. No allow row failed.
- `git diff --numstat BASE...HEAD -- hooks` → guard.test.js +55/-0. No existing row was edited or moved (AC9).
- Probe script, about 120 cases run on both the worktree guard and the BASE guard: all issue forms and the requested spellings (`~/.*`, `"$HOME"/*`, `${HOME}/*`, `C:/*`, `pwsh -c` / `powershell -c` from Bash, quoted globs) → deny. Subfolder globs and ordinary loops (`build/*`, `~/tmp/*`, `./dist/*`, `$HOME/tmp/*`, `for f in build/*; do rm -rf "$f"; done`, `for i in 1 2 3; ...`) → allow. The exceptions are listed under Findings and Out of scope.
- 500 KB timing probes (hostile inputs `~/` + `[]`×n, `~/` + `[a`×n, `/`×n + `*`, `.* `×n, `${HOME}` + `/`×n + `*`, a for list of `/* `×n, nested `for x in x; do`×n, `do for`×n, `del /s`×n, `$env:SystemDrive` + `\`×n) → each finished in 91–267 ms, the same range as BASE. The scan stays linear.

## Spec
- AC1 issue forms denied, each with a row → met (guard.test.js #82 block, first two `table('deny')` calls; the probe confirms both tools).
- AC2 other home spellings → met (#82 block rows; `${HOME}/*` and `${env:USERPROFILE}\*` work through the join at guard.js:765).
- AC3 children of the current folder and the root → met (`isWildcardOnly` / `childrenBase`, guard.js:466-489, plus rows).
- AC4 for-loop deny rows → met for unquoted text (guard.js:780-785, 848). A quoted for-loop is still allowed; see Findings.
- AC5 for-loop allow rows → met (rows; my probe also showed allow for two loops in a row and a newline followed by `rm -rf build`).
- AC6 cmd `del` / `erase` `/s` of a drive root, both tools → met (cdel run, guard.js:561-566, 729).
- AC7 `$env:SystemDrive` spellings → met (`TARGETS` / `HOME_WORDS`, guard.js:445-447, plus rows).
- AC8 subfolder and name-filtered globs allowed → met (rows and probe).
- AC9 earlier rows keep their decision → met (diff only appends rows; suite is green).
- AC10 500 KB timing per new check → met (12 `scanTimed` rows, plus my own hostile probes above).
- Design task 8, "Close a bare `cdel` run at every separator, like rm / ri" → missing (see Findings). implement.md says "Deviations: none".

## Findings
- [Important] hooks/guard.js:853-854: a bare `cdel` run never closes at a separator. Only rm, ri, rd and find are reset, which goes against design task 8. In PowerShell, `del` is the common Remove-Item alias, so after any `del x` a later `/s` word and a drive root anywhere in the text deny. Verified on the worktree vs BASE: `del foo.txt; cmd /c dir /s C:\` → deny (BASE allow), `del foo.txt; xcopy /s src C:\` → deny (BASE allow), `del /s foo.txt; Get-ChildItem C:\` → deny (BASE allow). → Add `if (runs.cdel && runs.cdel.bare) runs.cdel = null;` next to the rm / ri resets, and add PowerShell allow rows such as `del foo.txt; cmd /c dir /s C:\`. (confidence 90)
- [Important] hooks/guard.js:780-785 (with :734): the new for-loop rule only fires outside quotes, so wrapping the issue form in a shell call slips past it. `bash -c 'for f in /*; do rm -rf "$f"; done'`, `bash -c 'for f in ~/*; do rm -rf "$f"; done'` and `wsl bash -c 'for f in /*; do rm -rf "$f"; done'` → allow. The same delete without the loop, `bash -c 'rm -rf ~/*'`, is denied, and the piped `find / | while ...` form inside `bash -c` is also denied (through the find-run carry). Separators inside quotes are not read, so the quoted command is one stage. → Fix: set `stage.forList` for a `for` word read inside quotes (clean text, not ps), and at a rm / ri delete word carry the target when `quote !== null && stage.forList && stageReaches(stage)`. Add deny rows for the `bash -c` / `wsl bash -c` forms and an allow row such as `bash -c 'for f in build/*; do rm -rf "$f"; done'`. If the SM would rather not widen #82, file a follow-up and add a tagged known-limit allow row now. (confidence 80)

## Minor
- work/82/implement.md:18 says "Deviations: none", but design task 8's separator close was not done (see the first finding).

## Knowledge candidates
- Children glob: a base (root, `.`, a home word, `$env:SystemDrive` or a drive root), one or more separators, then a wildcard-only last part. A recursive delete of one is denied like the base itself (seen: hooks/guard.js `childrenBase`, `isTarget`).
- Wildcard-only part: a path part made only of `*`, `?`, `.` and bracket classes, with at least one `*`, `?` or class. It is the opposite of a filter pattern (seen: hooks/guard.js `isWildcardOnly`).
- Loop carry: a Bash loop whose head names a delete target (a piped while, or a for list) hands that target to every rm / Remove-Item in its body, up to the matching `done` (seen: hooks/guard.js `loopArmed` / `loopDepth`).
- cdel run: the run that cmd `del` / `erase` opens next to its Remove-Item run. `/s` plus a drive root completes it (seen: hooks/guard.js `markWord` cdel branch).
- Lone `?` is never a delete target, because it is PowerShell's Where-Object alias (seen: hooks/guard.js:489, design.md Assumptions).

## Out of scope
- `rm -rf "$HOME/tmp/"*` is denied on BASE and on this branch, because the lone `*` after the closing quote is a target word (hooks/guard.js `TARGETS`). This over-deny existed before this change.
- `cmd /c "del /s /q %SystemDrive%\*"` → allow. This is one of the plan Findings already listed as out of scope (cmd `%VAR%` spellings).
- A quoted piped `while` with no find run (for example `bash -c 'ls / | while read f; do rm -rf "$f"; done'`) is allowed on BASE and on this branch (verified). It runs into the same quote limit as the second finding, and that loop rule predates this change (hooks/guard.js:786-791).
