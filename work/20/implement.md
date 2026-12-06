# Implement #20
## Summary
Added `deleteDeny(text, ps)` to hooks/guard.js (Option C): one linear, quote-transparent word scan that opens a run at rm / rd / rmdir / Remove-Item and denies when the run has recursive, force (not for rd) and a root target. `decide()` calls it after the unchanged regex deny list and before `gitAsk`; a thrown error denies (fail closed). In clean text, runs close at separators; otherwise they reach the end of the text.

## Behaviors
- Subshell, backtick, quoted-word, prefixed rm root deletes (AC1, AC2, AC4, AC6) → task 1 deny table (red 20 → green)
- Today's deny, ask and allow decisions pinned (AC7, AC8, AC9) → task 2 tables (pass on add, guards)
- Long and mixed rm options (AC3, AC4) → task 3 table (red 4 → green)
- cmd rd / rmdir via Start-Process, `cmd /c "..."`, any switch order, quoted drive (AC1, AC5), under both PowerShell and Bash → task 4 tables (red → green)
- Grouped Remove-Item (AC2) → task 5 table (implemented together with task 4 in one commit)
- Runs close at separators in clean text; fail-closed deny rows for unclean text → task 6 tables (red 3 → green)
- Linearity: 9 timing rows on ~500 KB inputs, each < 2 s → task 7 `scanTimed` rows

## Verification
node --test hooks/ → 405 passed, 0 failed (1 pre-existing skipped)

## Deviations
- Task 5 code (the `ri` kind) landed in the task 4 commit because both kinds share one table-driven `markWord`; its tests were written and seen red first.
- The clean-text pass also treats `#` anywhere (not only comments) as unclean, per the design list.

## Review round 2
- [Important] `>|` noclobber redirect read as a pipe → fixed: `|` right after `>` is no separator; deny rows `"rm" -rf >|log ~`, `rm -r --force >| log /` (red first, 2 red)
- [Minor] `$[` arithmetic → fixed: `$[` is unclean in isCleanText; deny row `"rm" -rf $[1|1] ~` (red first)
- [Minor] header comment → fixed: one line about the delete scan
- [Minor] per-kind table refactor → skipped (optional, per SM)

## Out of scope
- The unchanged deny regexes are super-linear on hostile input (guard.js deny[0], deny[1], deny[2]); see design.md Out of scope.
- Unrecognized target spellings (`//`, `./*`, `${HOME}`), PowerShell aliases (`ri`, `del`), en-dash parameters, splatting, pipe-fed targets.
