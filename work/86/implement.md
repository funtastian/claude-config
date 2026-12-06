# Implement #86
## Summary
The git rules of the guard now share one end of a subcommand's own arguments (`buildArgIndex`, `ctx.argEnd`): redirections no longer end it, so options after `2>x` are read by checkout, clean, restore and switch. `git clean` stops at that end (no false ask for `git clean -n src` + newline + `tail -f`). Fully quoted option words are read in the clean, reset, branch -D, checkout `.`, restore, switch, stash and push rules. Reset asks on `--hard`, `--merge`, `--keep` anywhere in its own arguments.

## Behaviors
All rows are in the `#86` block at the end of hooks/guard.test.js (both tools, 87 rows plus 10 timing rows). Rows were written first and were red (71 failing) before the guard change; the guard change then made them green.
- Options after a redirection ask (checkout, switch, restore, clean) → `#86 ... ask (local changes / untracked)` rows (red → green)
- Clean's arguments end at the shared end → `table('allow', ...)` rows `git clean -n src` + LF + `tail -f log` etc. (red → green)
- Clean still asks after a path, a redirection or a continuation → `git clean src -f`, `git clean src \` + LF + `-f` (Bash), backtick + LF (PowerShell)
- Quoted words ask: clean, reset, branch -D, checkout `.`, restore `"--worktree"`, switch `"--discard-changes"`, stash, push → ask rows with their keyword
- Reset `--hard`/`--merge`/`--keep` anywhere → ask rows with "reset"
- Everyday and quoted-safe forms stay quiet → allow rows (AC4, AC8)
- 500 KB inputs → 5 `timedRun` rows per tool, all under 2 s

## Verification
- `node --test hooks/` → 1271 tests, 1270 pass, 0 fail, 1 skipped (the skip exists on BASE). No existing test row edited or removed (diff: 44 additions, 0 deletions).
- Differential fuzz, BASE = `git show b67a847:hooks/guard.js` (copied to the scratchpad as base-guard.js), HEAD = hooks/guard.js:
  `node work/86/fuzz.js <base guard.js> hooks/guard.js 100000 1` →
  - Bash: 100000 commands, ask → no decision 2283, all clean exceptions, other 0; deny changes 0; no decision → ask 8510; reason changes 277
  - PowerShell: 100000 commands, ask → no decision 2220, all clean exceptions, other 0; deny changes 0; no decision → ask 8902; reason changes 301
  - Seed 99: Bash 2371 clean exceptions, PowerShell 2277, other 0 in both. Exit code 0.
  - Self-check `node work/86/fuzz.js hooks/guard.js hooks/guard.js 20000 5` → 0 differences on both tools.
  - The clean exceptions are `git clean` calls whose force token lies after clean's own arguments (later line, `;`, `&&`, `|`, `#`, or a continuation of the other dialect). 20 examples are printed per tool by the script.
- Lint/build: none in the project.

## Deviations
- Reset has two new rules, not one: `--hard` keeps the old reason text, `--merge`/`--keep` get "git reset --merge / --keep discards uncommitted work". Reason: the existing row `git reset \` + LF + `--hard` ("same reason as plain form") broke with one shared new reason.
- PowerShell: a backtick that ends a line (continuation) is skipped by the new word reader, but restore (any path-less restore whose only word is that backtick) and checkout after `--` still count it as a word (`psContinuationAt`), because BASE read the backtick as a word and the fuzz showed ask → allow losses otherwise.
- A `-s`/`--source` without a value in restore now returns `paths && (!staged || worktree)` instead of false (BASE stopped reading at the redirection with a path already counted and asked). Only adds asks.
- The fuzz script ignores a clean force token that is the value of `-e`/`--exclude`, or a quoted token with a stray continuation char glued on, when deciding the clean exception (they are not force tokens for clean).
- `lastTokenIn`, `lastCleanForce`, `buildCheckoutIndex`, `checkoutForceIn` and `restoreWord` are removed, as the design said.

## Knowledge candidates
- Argument end: where a git subcommand's own arguments stop (unquoted line end that is no continuation, `;`, `|`, `&` outside a redirection, `#` after whitespace); redirections do not end it (seen: hooks/guard.js `buildArgIndex`).
- Fully quoted word: a whole word in one pair of quotes, read as its content; partly quoted words are not read (seen: guard.js `quotedContent`).
- BASE-vs-HEAD fuzz: `node work/86/fuzz.js <base> <head> [count] [seed]`; any ask → no decision other than the clean exception is a defect (seen: work/86/fuzz.js).
- Heredocs in the Bash tool lose backslashes; write backslash-heavy test or script text with the Edit/Write tools (seen: this run).

## Out of scope
- Partly quoted option words (`-"f"`, `"-"f`, `--"hard"`) still hide options in every git rule (plan Findings).
- The push force and main/master rules look ahead to the end of the line, so `git push origin feature && rm -f x` gives a false ask (plan Findings).
- `git restore "--staged" a.js` still asks, as on BASE.
- PowerShell: a path-less `git restore` followed by a backtick line end keeps asking through `psContinuationAt` (kept to avoid losing an ask; git itself rejects a path-less restore).
