# Implement #18
## Summary
`hooks/guard.js` now removes mentions (quoted arguments and heredoc/here-string bodies) before matching, but only when every command in the call is a text command (design Option B). Anything else, anything unsupported or malformed, and any masking error judges the original text as before. The deny/ask regexes and reason texts are untouched; the seam is `decide(text)` and `maskMentions(cmd, dialect)`. New `hooks/guard.test.js` (node:test, no deps) covers AC1-AC9.

## Behaviors
- Baseline deny/ask/allow tables (AC2, AC3, AC5, AC6, AC7, reason texts, doctor.sh shape) locked before the refactor -> `hooks/guard.test.js` (green against today's guard; only the 3 AC1 rows were red)
- AC1 rows red against the base guard (31 tests in the file fail with `GUARD_SCRIPT` set to base guard.js, including the three AC1 mentions) -> green after the scanner
- Bash quoted arguments of text commands masked; fail-closed cases keep deny -> "AC4 (Bash...)" and "fail closed" tables (red -> green)
- Bash heredocs (`<<`, `<<-`, quoted/unquoted delimiters, queue, `<<<`) -> "Bash heredocs" tables (red -> green)
- Bash `$( )` recursion, depth limit, pending-heredoc rule -> "Bash $( ... ) recursion" tables (red -> green)
- PowerShell quoting (`''`, `""`, backtick, Unicode quotes, `&`, comments) -> "PowerShell quoting" tables (red -> green)
- PowerShell here-strings -> "PowerShell here-strings" tables (red -> green)
- AC8 timing (500 KB a/b/c, each under 2 s: about 75-110 ms) -> "500 KB input" tests (green on first run; scanner is a linear index loop, no regex over quoted spans)

## Verification
- `node --test hooks/` -> 220 tests, 219 pass, 0 fail (1 skipped, pre-existing statusline test)
- `GUARD_SCRIPT=<base guard.js> node --test hooks/guard.test.js` -> 31 fail, 175 pass (AC1 rows fail on the base guard, as required)
- No package.json, no lint or build step in the repo.

## Deviations
- `$(echo "rm -rf / ")` bare (command position) stays deny as in design; `echo "$(echo "rm -rf / ")"` (text only) is allowed, which follows the "whole call is text commands" rule. My first test draft had it as deny; the design's extra case is the bare form.
- Added `--hostname-bin` to the `rg` exclusions (rg runs that program like `--pre`), `\r` treated as a newline in PowerShell, and a bail on lone `\r` or U+0085/2028/2029 in PowerShell here-string bodies. Unquoted Bash heredoc bodies containing a backslash are unsupported too (line continuation could move the delimiter). All fail closed.
- PowerShell here-string header must be followed by `\n` or `\r\n`.

## Out of scope
- Design's list stands: mixed calls (`git add -A && git commit -m "..."`, `cd x && gh issue create ...`) still keep today's decision (possible follow-up).
- Pre-existing quadratic cost of the rm/Remove-Item `.*` regexes: `rm -rf node_modules` took about 1.5 s once under load in a test run (hooks/guard.js:11-12); could threaten the 2 s limit on slow machines.
- Backtick-quoted target followed directly by a backtick or `)` (e.g. a `rm -rf /` inside backticks without trailing space) is allowed today and stays allowed (#20 territory).
