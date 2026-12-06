# Review #72
VERDICT: approve

Round 2. This round checks the three round-1 findings that commit 340494e fixed. The over-blocking Minor and the loop-body Minor are deferred to issue #73 and do not block this review.

## Checks
- `node --test hooks/` → 552 tests, 551 pass, 0 fail, 1 skipped (the skip was already there)
- `node --check hooks/guard.js` → OK. The project has no lint or build setup.
- dd enumeration: every token string up to length 6 over `dd`, `DD`, space, `\n`, `\r`, `\t`, `x`, `of=/dev/`, `a`, `\u2028` (1,111,111 strings), HEAD ddWritesDevice against the old regex `\bdd\s+.*of=/dev/`i → 0 over-matches, 0 under-matches. Round 1 found 412 under-matches here; they are gone.
- Random token fuzz: 200k strings, Bash and PowerShell, guard loaded in-process, HEAD compared with round 1 (3328169) and with BASE → no decision got weaker against either version. Compared with round 1 there were 4 new denies, all dd re-arm cases that BASE denied too.
- Structured pipe fuzz: 14,448 commands built as stage1 + joiner + optional middle stage + joiner + delete stage, with 13 Bash and 11 PowerShell joiners, checked against a pipeline oracle → 0 missed denies, and 0 cases where round 1 denied and HEAD does not. There were 160 over-denies, all of them PowerShell with a newline after a pipe stage (see Minor).
- 13 hostile 500 KB inputs end to end, one guard spawned per input (`echo / |\n`, `|\n`, `| \r\n`, `|&\n`, PS `| & `, `|&`, `| &\n`, `dd dd `, `dd \n`, `dd x dd\n`, and others) → worst case 219 ms, all under 2 s.
- The new regression rows fail without the fix: round 1 (3328169) allows `echo / |\nxargs rm -rf`, `find ~ -print0 |\n  xargs -0 rm -rf`, `|\r\n`, `|&\n`, `dd x dd\nof=/dev/sda`, `dd dd \nof=/dev/` and PS `Get-Item C:\ | & Remove-Item -Recurse -Force`. HEAD denies all of them.

## Spec
- Round-1 Important, pipe carry lost when a Bash pipe ends a line → fixed. `pipeOpen` (guard.js:266) is set at a single `|` and cleared at the next word (:317). While it is set, a Bash `\n` does not clear the carry (:328). Checked with multiple blank lines, `| \n\t`, `|\r\n\r\n`, `|&\n` and `sudo` prefixes, which all deny. `echo build |\n`, `echo / |\nls\nrm -rf build`, `echo / |\nxargs echo\nrm -rf build`, `||\n`, `&&\n`, `>|\n` and a quoted `"/ |\n"` all stay allowed.
- Round-1 Minor, dd re-arm → fixed. The arming test now runs on every character (guard.js:132-137), and the enumeration matches the old regex exactly in both directions.
- Round-1 Minor, PowerShell `| &` → fixed. With `pipeOpen` set, a PowerShell `&` keeps the carry. `| & ri`, `| & del`, `|\n& Remove-Item` and `| & 'Remove-Item'` deny. `| Out-Null & Remove-Item ... .\build`, `| & $f; Remove-Item ... .\build` and `|| & ...` stay allowed.
- AC1-AC10 from round 1 → still met (suite passes, and the fuzz shows nothing got weaker against round 1 or BASE)
- Scope creep → none. The diff since round 1 only touches ddWritesDevice, the pipe-separator branch and the new test rows.

## Findings
none

## Minor
- hooks/guard.js:328 In PowerShell the scanner treats a newline as whitespace, so the pipe carry runs past the end of a PowerShell statement. `Get-Item C:\ | Select-Object -First 5` + newline + `Remove-Item -Recurse -Force .\build` is denied. The plain `|` form was already denied in round 1. Round 2 adds the `| &` and `|\n&` forms. This fails closed and belongs to the over-blocking class deferred to #73.
- hooks/guard.js:327 The comment still says "Any other separator ends the pipeline". It does not mention the two `pipeOpen` exceptions (a Bash newline and a PowerShell `&` right after a pipe), which are only documented where the variable is declared at :266.

## Knowledge candidates
- pipeOpen: the delete-scan state "a single `|` was seen and no word since". While it is set, a Bash newline or a PowerShell `&` call operator continues the pipeline (seen: hooks/guard.js:266, :328)

## Out of scope
- The PowerShell scanner never treats a newline as a statement separator, which affects run closing as well as pipe carry (`(c === '\n' && !ps)` in deleteDeny, older than this change). This is the root cause of the PowerShell newline over-block above.
- The round-1 Out of scope items still apply: dd with a backslash continuation, `${HOME}\`/`$HOME\`, `C:\*.*`, and isCleanText treating `(`/`#` inside quotes as unclean.
