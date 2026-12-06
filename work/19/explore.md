# Explore #19
## Entry points
- stdin handler (hooks/guard.js:374-385): parses JSON, reads `tool_input.command`, picks dialect from `tool_name`, masks, calls `decide`, then `respond`.
- `decide(text)` (hooks/guard.js:39-43): deny list first, then ask list; returns `[decision, reason]` or null. This is the decision seam.
- `respond(decision, reason)` (hooks/guard.js:32-36): writes the `hookSpecificOutput` JSON to stdout.
- `maskMentions(cmd, dialect)` (hooks/guard.js:74-76): the #18 seam. Returns masked text or throws; the caller falls back to the original command (hooks/guard.js:382-383).

## Touched code
- hooks/guard.js:22-30 `ask` array: six regex/reason pairs. All git rules begin with a literal `\bgit\s+<subcommand>`, so a global option between `git` and the subcommand breaks the match.
  - :23 force push `\bgit\s+push\b.*\s(--force|-f)(\s|$)`, reason "Force push rewrites remote history (use --force-with-lease if you must)".
  - :24 push to main/master `\bgit\s+push\b.*\b(main|master)\b`.
  - :25 `\bgit\s+reset\s+--hard\b`.
  - :26 `\bgit\s+clean\s+-[a-zA-Z]*f`.
  - :28 `\bgit\s+branch\s+-D\b`, case-sensitive (plain RegExp, not `R`).
  - :29 `\bgit\s+(checkout|restore)\s+(--\s+)?\.(\s|$)`.
- hooks/guard.js:11 `R()` builds case-insensitive regexes; the ask rules use it except :28.
- hooks/guard.js:13-20 `deny` array: not in scope (per plan).
- hooks/guard.js:67 `isTextCommand` git case: only `git commit` counts as a text command, so `git -C ... ` forms are never masked as text.
- hooks/guard.js:280, 285, 289 PowerShell `git`/`gh` handling: `multi()` treats `git` as a multi-word command in the PS masker.
- hooks/guard.js:98, 102 bash masker fast exit and segment check: the first word `git` skips the early bail and is judged by `isTextCommand`.
- hooks/guard.js:4 header comment describes the ask rules.

## Patterns and conventions
- Rule table of `[regex, reason]` pairs, with reason text ending in a period when printed as `Guard hook: ${why}.` (hooks/guard.js:41).
- Case-sensitivity is a deliberate exception for `branch -D` (hooks/guard.js:27-28).
- The file is one self-contained CommonJS script with no `require`: work/18/design.md:6 (cloud/setup.sh:16 fetches only this file).
- Fail-closed masking: any error in `maskMentions` judges the original text (hooks/guard.js:7-8, 382).
- Force-with-lease is excluded by the `(\s|$)` after `--force`/`-f` (hooks/guard.js:23); `--force-with-lease` does not match.

## Tests
- Runner and command: `node --test hooks/` (work/18/design.md:8, AC9 of #18). Plan says `node --test`.
- Layout: `hooks/guard.test.js`, `node:test` + `node:assert`, spawns the script via `spawnSync(process.execPath, [GUARD], ...)` (hooks/guard.test.js:1-7).
- Helpers: `run(command, toolName)` (hooks/guard.test.js:8), `decisionOf` (:9-12), `table(expected, commands, toolName)` (:13-15).
- Existing ask cases: hooks/guard.test.js:69-73 (e.g. `git push --force`, `git push -f origin feature`, `git checkout -- .`), allow cases for `--force-with-lease`: :78.
- Reason-text check: hooks/guard.test.js:91-96 (exact `Guard hook: Force push ...` string).
- Stdout/exit contract tests: hooks/guard.test.js:82-84.

## Essential files
- work/19/plan.md (the criteria)
- hooks/guard.js (ask array :22-30, decide :39-43, respond :32-36, stdin handler :374-385)
- hooks/guard.test.js (helpers :6-15, ask table :69-74, allow table :77-80, reason test :91-96)
- work/18/design.md (the #18 seam and constraints: single file, node:test, fail-closed)
- hooks/guard.js masker functions (:74-76 maskMentions, :56-71 isTextCommand) for how `git` is classified

## Out of scope
- hooks/guard.js:24 `\bgit\s+push\b.*\b(main|master)\b`: `\b` matches around `-`, so e.g. `feature-main` also matches; observed from the regex, not run.
- hooks/guard.js:28 `branch -D` is the only case-sensitive rule; `-d` lowercase is intentionally allowed (comment :27). Noted as a fact, no judgment.
