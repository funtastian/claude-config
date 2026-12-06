# Explore #65
## Entry points
- decide(text, ps) (hooks/guard.js:303): deny list, then deleteDeny (306), then gitAsk (308). Returns ['ask', reason] or null.
- gitAsk(text, ps) (guard.js:93): git scan; start regex `\bgit\s+` at 95, `lower` flag at 98.
- deleteDeny(text, ps) (guard.js:228): word scan for rm/rd/ri; also tracks git prefix words and global options (224-271).
- maskMentions / maskBash / maskPowerShell (guard.js:342, 346, 537): text-command masking. Caller of maskMentions not read.
## Touched code
- gitRules (guard.js:23-31): sticky regexes tested at each word position. Push rules at 24 (`push\b.*\s(--force|-f)(\s|$)`) and 25 (`push\b.*\b(main|master)\b`) contain unbounded `.*`; not charged to budget (comment 17). Reset 26, clean 27, branch -D 29 (case-sensitive, `lowerOnly`), checkout/restore 30.
- gitWordEnd(s, i, ps) (guard.js:36-90): returns word end or -1. Bash `\` escapes next char (78-79, 84 breaks on `\`). `"..."` with `\`/backtick handling (41-54). `'...'` via indexOf (55-58). `$(`...`)` (59-74). Backtick pair (75-77). Only `$(` is handled after `$`; `$'` is not special (line 59), so the `'` opens a plain single-quote span (55-58, break at 84).
- gitAsk loop (guard.js:97-119): option count MAX_GIT_OPTIONS=12 (110); word parsed by gitWordEnd (111); -1 returns GIT_TOO_COMPLEX (112); budget 4n+100000 (96, 113-114); a word is an option only if it starts with `-` (108) or follows an option (109). A quoted `"-C"` or `'--no-pager'` does not start with `-`, so it is taken as the subcommand (109) and the rules are tested there.
- Mechanism for AC6 (`git log --grep "git -C it's"`): match at `git ` inside the quotes (95); `-C` is an option (108), afterOption=true (115) makes `it's"` an option value; gitWordEnd hits unmatched `'` and returns -1 (57, 112).
- Line continuation: start regex needs `\s+` directly after `git` (95), so `git \<newline>` does not match; PowerShell backtick+newline also does not match. In gitWordEnd, Bash `\` skips one char (79) and ps backtick skips one char (79), so a continuation inside a word is parsed as part of the word.
- `git.exe`: start regex needs `git` + whitespace (95); no `.exe` handling in gitAsk. deleteKind strips `.exe` (guard.js:158) but only for rm/rd/ri names, not git.
- isBreakChar (guard.js:142-150): splits on whitespace, `"`, `'`, `,`, `=`, `;`, `&`, `|`, parens, braces, `<`, `>`, backtick. Backslash is NOT a break char; `$` is not a break char either.
- deleteDeny git handling (guard.js:224-227, 263-271): PREFIX_WORDS includes `git` (224); GIT_OPT_VALUE `-c --git-dir --work-tree --namespace` (226); GIT_OPT_FLAG regex (227); `-C` and GIT_OPT_VALUE take a separate value (267, 265); `=`-split values handled (266). Exact-match lowercase compare (`lw`, 264), so `git.exe` is not a prefix word (269-270). Because isBreakChar splits at quote characters, a quoted `"-C"` yields a `-C` word here (quote toggled at 277).
- isCleanText (guard.js:205-221): returns false on backtick, `(`, `)`, `{`, `}`, `#` (212), on `\` in bash (213), `<<`, `$'`, `@'`, `@"`, `$[` (215-218), typographic quotes (210), unterminated quote (220). Unclean text never closes a run; newline and `;` separators only count when clean (275, 279).
- deleteDeny separators (guard.js:279-291): `;`, `|`, `&`, newline (bash only), reset `gitOpts`/`optValue`/`valueEnd` (282).
- isTextCommand (guard.js:324-339): `git` is text only when word 2 is `commit` (335); `gh issue|pr create|edit|comment` (336). `echo`, `cat`, `grep`, `findstr`, `rg`, `printf` (331-334).
- maskBash fast exit (guard.js:366) and per-segment check (370): first word must be `git`/`gh` or a text command. maskPowerShell `multi()` (548) and checks (553, 557).
- deny regex `dd` (guard.js:125): `\bdd\s+.*of=/dev/`, unbounded `.*`, not in the budget.
## Patterns and conventions
- Sticky regex per rule, `lastIndex = pos` (guard.js:105-106): gitRules 24-30.
- Word scan with a budget and fail-closed `-1` / GIT_TOO_COMPLEX (guard.js:96, 112, 114).
- Word classification with a `bare` flag for segment-start words (guard.js:261, 236-238).
- Fail closed in decide: a deleteDeny throw is treated as a deny (guard.js:306).
## Tests
- Runner and command: node:test (hooks/guard.test.js:1). Command not verified in this run.
- Layout: rows via table(decision, [commands]) (guard.test.js:70-78); sameAsk(a, b) (236-241); timed (214) and timedRun (286) for 500 KB inputs; scanTimed (377) for delete-scan timing.
- Closest example: guard.test.js:236 (`sameAsk('git -C ../repo push --force origin feature', ...)`) and guard.test.js:303 (timedRun, 500 KB of backticks then reset --hard).
## Essential files
- hooks/guard.js (lines 13-121 git scan; 129-294 delete scan; 313-557 masking)
- hooks/guard.test.js (lines 70-110 rows, 214-304 git timing, 376-410 delete timing)
- work/65/plan.md (acceptance criteria AC1-AC10)
## Out of scope
- dd regex `\bdd\s+.*of=/dev/` (hooks/guard.js:125): unbounded `.*`, not charged to the budget; same shape as the push rules.
- Findings in plan.md (`+` refspec, `-uf`) are not seen in gitRules (guard.js:24): `--force|-f` only, exact.
