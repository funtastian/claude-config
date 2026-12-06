# Implement #65
## Summary
Guard git scan (hooks/guard.js): push rules are linear (lookahead tables), `git.exe` accepted, quoted and `$'` global option words count as options, Bash ANSI-C quoting parsed, line continuations read through a joined view, quoted git mentions read only up to the closing quote, and `git -C/--no-pager/--git-dir/--work-tree ... commit` is a text command.

## Behaviors
- Tasks 1-8 of design.md, one block of rows ("#65") at the end of hooks/guard.test.js. Rows were written first and run red (push-repeat timeouts, git.exe, quoted options, ANSI-C, continuations, mention, `-C commit`), then green after the guard.js change. Rows that already passed before (force/main hostile inputs, other-rule timings, force-with-lease, deny/ask pins) are the pins from task 8.
- AC1/AC8 → `#65 timing ...` rows; AC2 → continuation sameAsk rows; AC3 → git.exe rows; AC4 → quoted option rows; AC5 → ANSI-C rows; AC6 → mention rows; AC7/AC9 → commit/deny/ask rows.

## Verification
cd worktree && node --test hooks/ → 537 tests, 536 passed, 0 failed, 1 skipped (existing skip)

## Deviations
- Tests use a new local helper `sameAskT` (with tool name) and `timedT` (with reason check) inside the #65 block instead of changing `sameAsk`/`timedRun`, to keep the merge with #72 clean.
- Single commit for code plus tests, not one per task.

## Review round 2
- [Critical] unparseable word in a quoted mention hid rule hits (cmd /c with O'Brien paths, ssh split quotes) -> fixed: on an unparseable word in a limited walk, gitScan now reads the rest of the text as whitespace words and tests the rules at each word start (wordScan, each region read once, charged to the budget); a rule hit asks with its reason, otherwise no decision (AC6 holds). Budget exhaustion still asks. Rows added for the cmd /c, ssh and PowerShell cases. BASE suite vs HEAD guard: 446/446.
- [Minor] guard.js limit comment -> added. sameAskT/timedT dedup -> left for after the #72 rebase (per SM).

## Knowledge candidates
- text command / mention / fail closed / hook timeout / clean text / quoted git mention / joined view: as listed in plan.md and design.md.

## Out of scope
- As listed in plan.md and design.md (quoted `git` word, quoted subcommand, `+refspec`, `-uf`, `sh -c "git push --force"` not asking).
