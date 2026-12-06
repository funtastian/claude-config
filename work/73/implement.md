# Implement #73
## Summary
The recursive delete scan in hooks/guard.js no longer denies filtered find/grep/Get-ChildItem `.` forms, quoted or trailing-comment text, simple `${NAME}`, and PowerShell multi-line statements. All changes are inside the delete scan; one new test block at the end of hooks/guard.test.js.

## Behaviors
- `find . -name __pycache__ -exec rm -rf {} +` allowed, `find . -exec ...` and `find ~ -name ...` denied → #73 block rows (red → green)
- `find . -name '*.tmp' -delete` allowed (moved from the #72 deny row), `find . -delete`, `-type f`, `'*'`, `/`, `..`, `-delete -name`, `-o -delete`, negation denied → same block
- filtered find / `grep -rl foo .` / `Get-ChildItem . -Include` stage does not carry `.` into `xargs rm` / `Remove-Item`; unfiltered or other targets still deny
- `git add . && git commit -m "wip (temp)" && rm -rf build`, `tar ... . && rm -rf build # done`, PowerShell `Set-Location ${HOME}; Remove-Item ... .\obj` allowed; unclean cases with real root targets still deny
- PowerShell newline ends a statement (except after `|` or `,`, leading `|` continues) → newline rows
- loop-body gap recorded as a known-limit allow row (#75)

## Verification
node --test hooks/guard.test.js → 576 tests, 576 pass, 0 fail (red before the code change: 11 fail, exactly the new allow rows)

## Deviations
- Per SM answer (#65 makes the git scan call `isCleanText` too): `isCleanText` keeps its behavior for every default caller. The relaxations (empty `{}`, quoted grouping/`#` literal, trailing comment, simple `${NAME}`) sit behind a third argument `relaxed = false`; only `deleteDeny` passes `true`. The design assumed isCleanText was delete-scan-only.
- markFindWord also sets `filter = false` when negation is read, so a filter that came before `!`/`-not` gives no exemption (design says any negation means no exemption).
- The stage command word is passed to markStageWord when it is not a recognised filtering command (fail closed); design said it is never passed.
- Tasks 1-9 landed in one commit rather than one per task.

## Review round 2
- Important 1 (find `,` and `( )`) -> fixed: any `,`, `(`, `)` while a find run or stage is open sets negated and drops the filter; deny rows added
- Important 2 (transform stage between filtered `.` and delete) -> fixed: pendingDot, a stage without a delete word turns it into a pipe target; deny rows added
- Minor isFilterPattern (`.+`, `[a-z]*`, empty) -> fixed; also `grep -e ''` (matches all) and a find pattern option followed by an option (empty quoted pattern is no word) fail closed
- Minor bash `${x:0:1}` -> fixed: `:` allowed in `${...}` only for PowerShell
- Minor missing branch rows (-not, -or, --files-with-matches, -Include:value, -Filter, -Inc) -> added
- Verification round 2: node --test hooks/ -> 692 tests, 691 pass, 0 fail, 1 skipped (pre-existing)

## Knowledge candidates
- relaxed clean check: `isCleanText(text, ps, true)`, the delete scan's own clean test; default false keeps the strict check for other callers (seen: hooks/guard.js)

## Out of scope
- none beyond design.md's own Out of scope list
