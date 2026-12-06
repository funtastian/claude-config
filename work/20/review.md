# Review #20
VERDICT: approve

Round 2. This round covers fix commit 01f047b (`>|` redirect, `$[` unclean, header line) and a new probe of the separator model.

## Checks
- `node --test hooks/` (HEAD 3128f4d) → 406 tests, 405 pass, 0 fail, 1 skipped (the skip was already there before this change)
- `GUARD_SCRIPT=<guard.js at 7f88bfb, before the fix> node --test hooks/guard.test.js` → 382 pass, 3 fail. The 3 failures are exactly the new rows `"rm" -rf >|log ~`, `rm -r --force >| log /` and `"rm" -rf $[1|1] ~`, so the regression rows really exercise the fix.
- The repo has no lint or build config (no package.json), so there is nothing to run. n/a
- I re-ran the round 1 probe (scratchpad cases1.js, 79 commands) on HEAD → 73 ok. The 4 `>|` rows that were misses in round 1 now deny. The 5 remaining "misses" are the same ones explained in round 1: one is a fail-closed false positive with `\r`, one is the cmd `^&` form that PowerShell won't parse, and three are deny[1] false positives that come from BASE.
- Round 2 separator probe (scratchpad cases5.js, 50 commands, HEAD vs BASE and vs 7f88bfb):
  - These Bash redirect forms all keep the rm run open and deny: `>|`, `2>|`, `&>`, `&>>`, `2>&1`, `>&2`, `>&file`, `<&-`, `0<&-`, `2>&-`, `<>`, `<<<` (unclean), `>/dev/null 2>&1`.
  - These real separators still close the run, so the command is allowed: `|&`, `&&`, `&`, `| `, `;`, `||`.
  - These PowerShell redirects all deny with a root target after them: `2>&1`, `*>&1`, `2>$null`, `*>$null`, `>>`, `3>&1`.
  - PowerShell here-strings `@'…'@` and `@"…"@` are unclean, so they deny.
  - cmd `"rd … ^& C:\"`, `"&"` and `2>nul` / `>nul 2>&1` all deny.
  - I confirmed in bash that `&>|` and `>>|` are syntax errors, so `|` after `>` can only belong to `>|`. Not closing the run there can only add denies.
  - I found no case where a character is read as a separator but the shell does not treat it as one (that would fail open).

## Spec
- AC1 regression forms deny → met (deleteDeny guard.js:229-249; unchanged since round 1)
- AC2 subshell/substitution → met
- AC3 long/mixed rm options → met (now also with `>|` in between: `rm -r --force >| log /` denies)
- AC4 quoted command word → met (now also with `>|` in between: `"rm" -rf >|log ~` denies)
- AC5 cmd rd/rmdir → met
- AC6 prefixes → met
- AC7 deny kept → met (the deny array is untouched; the task 2 tables pass)
- AC8 ask kept → met
- AC9 allow kept → met (the AC9 table passes on HEAD)
- AC10 one test per AC1–AC6 command, suite green → met (406 tests, 0 fail)
- Design task 6 "anything not modelled widens the run (fails closed)" → met. The round 1 `>|` gap is fixed (guard.js:241). `$[` is now unclean (guard.js:213). The new rows are guard.test.js:372.
- Round 1 Minor "header comment" → met (guard.js:9)

## Findings
- none

## Minor
- guard.js:147-153 and guard.js:143 In PowerShell, `*>` is the all-streams redirect. Because `>` is a word break, the `*` before it is read as a standalone word, which is the `*` target. So `Remove-Item -Recurse -Force .\dist *>$null`, `... .\dist *> $null` and `Remove-Item -Recurse -Force dist *>&1 | Out-Null` now deny; BASE allowed all three. This is a new false positive in clean text. It fails closed, and the plan accepts false positives, so it does not block. A cheap fix: when `ps` is set, skip a `*` word that is directly followed by `>`. In Bash `*>` is a glob followed by a redirect, so the deny there is correct.

## Out of scope
- `rm -rf build 2>/dev/null; ls ~` and `rm -rf dist &>/dev/null && echo ~` deny on both HEAD and BASE, because the old deny[0] regex matches across separators (guard.js:124). This change does not cause it.
- These items are carried over from round 1 and are still open:
  - deny[1] matches across separators (`Remove-Item -Recurse -Force x; Get-ChildItem C:\`).
  - deny[1] takes about 14 s on about 480 KB of hostile input. This needs a follow-up issue if none exists.
  - The PowerShell `rd`/`rmdir` aliases of Remove-Item are not caught (pre-existing).
