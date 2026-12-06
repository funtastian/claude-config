# Review #73
VERDICT: changes-requested

## Checks
- `node --test hooks/` (all hook tests) → 667 tests, 666 pass, 0 fail, 1 skipped (pre-existing statusline skip)
- `node --test hooks/guard.test.js` → 646 tests, 646 pass, 0 fail
- `node --check hooks/guard.js` → ok. There is no lint or build config (no package.json, no eslint config).
- BASE guard.test.js run against the HEAD guard (`GUARD_SCRIPT=<HEAD guard.js>`) → 601 tests, 600 pass, 1 fail: only `find . -name '*.tmp' -delete` (the planned AC3 move). AC10 holds for the existing rows.
- HEAD guard.test.js run against the BASE guard → 11 fail. All 11 are new #73 allow rows, so the regression rows really fail without the fix.
- Timing: 19 inputs of 500 KB aimed at the new code paths (`find . -name x` repeated, `-o` chains, `${a}` repeated, open `${`, `{}` repeated, quoted `(#{`, long trailing comment, `a # ` + NL, grep `-l` clusters, PowerShell `|`+NL, `,`+NL, NL-only, NL+`|`, Get-ChildItem `-Include` stages). Worst case: 236 ms in-process and 229 ms through the spawned hook, well under the 2 s limit.
- Git scan and isCleanText: gitAsk still calls `isCleanText(text, ps)` (guard.js:164, unchanged against BASE). A differential fuzz of 300k random texts in both dialects found 0 differences between the BASE `isCleanText(text, ps)` and the HEAD strict (non-relaxed) call.
- Differential fuzz of BASE vs HEAD `decide`: 300k random token texts that name `/ ~ .. C:\ $HOME ${HOME}`. It found 406 deny→allow flips, and I read all of them by hand. In every one, the root word sits in a separate statement or before the delete word in the same stage, both of which the plan's Assumptions allow. None is a root, home or drive-root delete reaching the delete.
- 167 hand-written hostile cases (scratchpad cases.js): all plan AC rows match. Mismatches are listed under Findings.

## Spec
- AC1 four find/pipe forms allow → met (guard.test.js #73 block; checked in-process)
- AC2 three unclean-text forms allow → met (block rows; the gitAsk result for the `git commit` form is allow)
- AC3 filtered `find .`/`./src` `-delete` allow, with a note on the moved row → met (guard.test.js block comment "Moved from deny (#72) to allow"; the row was removed from the #72 deny list)
- AC4 unfiltered current-folder deletes deny → met for the listed rows. Partial for the intent: the same unfiltered wipe written with find's `,` operator or quoted `( )` groups is now allowed (Finding 1).
- AC5 filtered commands with root, home, drive-root or parent search roots deny → met (rows; plus `find . /`, `find / .`, `find . ~`, `find ~/`, `/c`, `/*`, `${HOME}` and `"$HOME"` roots, `grep ... . /`, Get-ChildItem `C:\` or `~` as a second path: all deny)
- AC6 unclean-text root deletes deny → met
- AC7 PowerShell newline ends a statement → met
- AC8 PowerShell `|`+NL, `,`+NL and leading `|` keep the carry → met (also with CRLF, blank lines between, and indented leading `|`)
- AC9 loop-body known limit (#75) → met
- AC10 no other deny row flips → met for the suite. Not met for the plan's Assumption that no delete reaching the whole current folder turns into an allow (Findings 1 and 2).
- Issue comment: the comment at the old guard.js:327 names the two pipeOpen exceptions → met (guard.js:526-529)

## Findings
- [Important] hooks/guard.js:328-337, 355-359, 429 (markFindWord / find run / find stage). The find filter ignores two find operators: GNU's `,` list operator and `( )` groups. Both are break characters, so they never reach markFindWord as words. Quoted parentheses also make the text clean now (relaxed isCleanText), so the bare-run exemption applies. As a result these commands deny at BASE and are allowed at HEAD:
  - `find . -name x , -delete`
  - `find . -name x , -exec rm -rf {} +`
  - `find . -name x , -print | xargs rm -rf`
  - `find . '(' -true -o -name x ')' -delete`
  - `find . "(" -type f -o -name x ")" -delete`
  - `find . '(' -type d -o -name x ')' -exec rm -rf {} +`
  - `find . '(' -type f -o -name x ')' -print | xargs rm -rf`

  Each one deletes everything under the current folder. I checked this with GNU find using `-print` in a scratch folder: the `,` form and the `( -type f -o -name x )` form list every entry. This breaks plan Scope "Unfiltered current-folder deletes stay denied" and design's fail-closed constraint.

  Fix: in deleteDeny, when a `,`, `(` or `)` character is read (in any quote state) while `runs.find` is open or `stage.kind === 'find'`, mark that run or stage as `negated = true` and `filter = false`, so it gets no exemption. Add deny rows for the forms above. (confidence 90)
- [Important] hooks/guard.js:530-533 (pipe handoff with stageReaches). A filtered `.` is exempt for every later stage, not only for the delete that comes right after it. A transform stage in between can turn the filtered matches into the current folder itself:
  - `Get-ChildItem . -Recurse -Include *.tmp | Select-Object -ExpandProperty Directory | Remove-Item -Recurse -Force`
  - `... | % Directory | Remove-Item -Recurse -Force`
  - Bash `find . -name '*.tmp' | xargs dirname | xargs rm -rf`

  All three are allowed at HEAD and denied at BASE. I checked in Windows PowerShell 5.1 with a read-only pipeline: `.Directory` of a top-level match is the current folder's full path, so Remove-Item wipes the current folder. This breaks the plan's Expected "Commands whose delete reaches ... the whole current folder are still denied".

  Fix: limit the exemption to the stage right before the delete. When `|` ends a stage whose `.` is filtered, remember a pending filtered dot. When the next stage ends at another `|` without a delete word in it, turn the pending dot into `pipeTarget = true`. Add deny rows for the forms above. Alternatively, if the SM accepts this as a known limit, add an allow row marked as a known limit and open a tracking issue. (confidence 80)

## Minor
- hooks/guard.js:324 `isFilterPattern` counts patterns that match everything as filters: `find . -regex '.+' -delete`, `find . -name '[a-z]*' -delete` and `grep -rl -e foo -e '' . | xargs rm -rf` are now allowed (deny at BASE). This is a heuristic limit of the design; consider adding `+` and bracket-only classes, or a note.
- hooks/guard.js:378 `SIMPLE_BRACE` allows `:` in both shells. In bash `${PWD:0:1}` is substring expansion (value `/`). It is now clean, so `ls / && rm -rf ${PWD:0:1}` flips from deny to allow. The deny at BASE only happened because the text was unclean (`rm -rf ${PWD:0:1}` alone was already allowed). Allowing `:` only when `ps` is set (for `${env:...}`) would keep bash strict.
- hooks/guard.test.js #73 block: no rows for the `-not`, `-or`, `--files-with-matches`, `-Include:value`/`-Filter` colon forms or the abbreviated `-Inc` (fail-closed) branches that the design names.

## Knowledge candidates
- pipeline stage state: the delete scan's per-stage record (command kind find/grep/gci, dot, hard, filter marks) that decides whether a stage hands `.` on to a later rm/Remove-Item (seen: hooks/guard.js newStage/markStageWord/stageReaches)
- filtered dot: a `.` search root narrowed by a name filter (find -name/-path/-regex, grep -l with a pattern, Get-ChildItem -Include/-Filter) that is not handed on as a target (seen: hooks/guard.js header comment; plan #73 Assumptions)
- wipe: find-run mark set when `-delete` is read while the root is `.` and no filter is active at that moment; find runs deny on `del` and (`hard` or `wipe`) (seen: hooks/guard.js:358)
- relaxed clean check: `isCleanText(text, ps, true)`, used by the delete scan only; the git scan keeps the strict check (seen: hooks/guard.js:379, 481; implement.md)

## Out of scope
- `rm -rf ${HOME:-/}` (and other `${x:-/}` default forms) is allowed at BASE and at HEAD; the default value is never judged (hooks/guard.js:498 judges only `${NAME}`).
- `rm -rf ${PWD:0:1}` on its own is allowed at BASE and at HEAD (substring expansion is not judged).
