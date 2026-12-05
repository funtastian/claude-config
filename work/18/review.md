# Review #18
VERDICT: approve
## Checks
- `node --test hooks/` → 220 tests, 219 pass, 0 fail, 1 skipped (pre-existing statusline skip)
- `node --test hooks/guard.test.js` → 206 tests, 206 pass, 0 fail (AC8 500 KB cases about 150 ms each)
- `GUARD_SCRIPT=<base 05508d7 guard.js in scratch> node --test hooks/guard.test.js` → 31 fail, 175 pass; the failures are all allow rows, including the three AC1 rows (regression test is red without the fix)
- No package.json, no node_modules; test file requires only `node:test`, `node:assert`, `path`, `child_process` (AC9)
- No lint or build step in the repo
## Spec
- AC1 three mention commands allowed → met (guard.js maskBash; test rows red on base, green on HEAD)
- AC2 real dangerous commands deny, Bash and PowerShell → met (any non-text command makes maskBash/maskPowerShell bail, so the original text is judged as before; AC2 tables green)
- AC3 executed or possibly executed text deny → met (sh/bash/ssh/eval/unknown programs are not text commands; `$(`/backtick/`${` in heredocs or `@"` here-strings bail; `| sh` ends a non-text segment; tables green)
- AC4 mentions allowed (Bash, heredocs, `$( )`, PowerShell) → met (tables green, red on base)
- AC5 git ask rules, deny beats ask → met (`decide` keeps deny-then-ask order, guard.js:39-43)
- AC6 quoting tricks and malformed quoting deny → met (unterminated quote, missing heredoc end, pending heredoc at end, quote in mid-word for PowerShell, Unicode quotes all bail to original text)
- AC7 allowed-today stays allowed; invalid JSON, empty, missing command silent → met (guard.js:377-379; tests green)
- AC8 500 KB inputs under 2 s → met (index-based linear scanner; measured about 150 ms)
- AC9 `node --test`, no dependencies, AC1 red on base → met (verified above)
- Design constraints: single self-contained file, no local require → met; reason texts and regexes unchanged → met (diff touches only header comment, handler and new functions); missing `tool_name` means Bash → met (guard.js:380); masking error judges original text → met (guard.js:381-383)
- Scope: nothing unrequested added; `rg --hostname-bin` exclusion, PowerShell `\r` handling and unquoted-heredoc backslash bail are fail-closed tightenings documented in implement.md Deviations
## Findings
- none at confidence 80 or higher
## Minor
- Review scope note: the fail-closed argument was checked by reading the code (every non-text first word, unsupported construct or malformed input throws, and the handler then judges the original command) and by the committed fail-closed tables; no further independent bypass inputs were constructed in this review.
- hooks/guard.js:52 `VAL_LEN = 12` and guard.js:92 the 24-character `lit` cap are unexplained magic numbers; a one-line comment on why these limits are safe (only prefixes like `-v`, `--pre` are tested) would help the next reviewer.
- hooks/guard.js:85-262 and 269-372: `word`/`addVal`/`addLit`/`endWord`/`endSeg` are duplicated between the Bash and PowerShell scanners; acceptable for a single-file hook, but a shared helper would reduce drift.
## Out of scope
- Pre-existing quadratic cost of the rm/Remove-Item `.*` + dangerTarget regexes on long commands (hooks/guard.js:14-15); implement.md saw about 1.5 s once under load, which could threaten the hook timeout on slow machines. Already listed in design.md Out of scope.
- #19 and #20 forms (git global options before push/reset, subshell and quoted command-name root deletes) unchanged, as planned.
