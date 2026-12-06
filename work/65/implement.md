# Implement #65
## Summary
Guard git scan (hooks/guard.js): push rules are linear (lookahead tables), `git.exe` accepted, quoted and `$'` global option words count as options, Bash ANSI-C quoting parsed, line continuations read through a joined view, quoted git mentions read only up to the closing quote, and `git -C/--no-pager/--git-dir/--work-tree ... commit` is a text command.

## Behaviors
- Tasks 1-8 of design.md, one block of rows ("#65") at the end of hooks/guard.test.js. Rows were written first and run red (push-repeat timeouts, git.exe, quoted options, ANSI-C, continuations, mention, `-C commit`), then green after the guard.js change. Rows that already passed before (force/main hostile inputs, other-rule timings, force-with-lease, deny/ask pins) are the pins from task 8.
- AC1/AC8 → `#65 timing ...` rows; AC2 → continuation sameAsk rows; AC3 → git.exe rows; AC4 → quoted option rows; AC5 → ANSI-C rows; AC6 → mention rows; AC7/AC9 → commit/deny/ask rows.

## Verification
cd worktree && node --test hooks/ → 529 tests, 528 passed, 0 failed, 1 skipped (existing skip)

## Deviations
- Tests use a new local helper `sameAskT` (with tool name) and `timedT` (with reason check) inside the #65 block instead of changing `sameAsk`/`timedRun`, to keep the merge with #72 clean.
- Single commit for code plus tests, not one per task.

## Knowledge candidates
- text command / mention / fail closed / hook timeout / clean text / quoted git mention / joined view: as listed in plan.md and design.md.

## Out of scope
- As listed in plan.md and design.md (quoted `git` word, quoted subcommand, `+refspec`, `-uf`, `sh -c "git push --force"` not asking).
