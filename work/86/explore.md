# Explore #86
## Entry points
- guard.js stdin handler (hooks/guard.js:1218-1219): reads the hook JSON from stdin; Bash and PowerShell tool_input.command go to decide().
- decide (hooks/guard.js:869): deny list first, then ask list; calls gitAsk for git text.
- gitAsk (hooks/guard.js:307): runs gitAskChain on the text, then on the PS space view (PS_BREAKS, line 306).
- gitAskChain (hooks/guard.js:295): gitScan on the original text, then on joinContinuations (line 268) and quoteIdiomView (line 290).
- gitScan (hooks/guard.js:328-430): finds `git` mentions (line 330), walks each to its subcommand, tests gitRules at each word position (walk, line 370).

## Touched code
- gitRules (hooks/guard.js:24-35): ordered [regex, reason, lowerOnly, argsReader]. reset rule line 25 is `reset\s+--hard\b` with no argument reader. clean line 26 uses cleanForces. branch -D line 28 (case-sensitive, lowerOnly flag). checkout/restore `.` rule line 29. checkout reader line 31 (checkoutDiscards). restore reader line 32 (restoreDiscards). switch reader line 33 (switchDiscards). stash drop/clear line 34.
- Word readers: nextWord (line 39-47) ends a word at whitespace or isSep (`; & | ( ) < >`); a separator ends the arguments. shortLetters (line 48). longAbbrev (line 128), forceWord (line 129-135).
- Force token regexes: CLEAN_FORCE_TOKEN (line 50, whitespace then --force or short group with f/F); CHECKOUT_FORCE_TOKEN (line 52, same plus whole-word `"-f"`, `'-f'`, `"--force"`, `'--force'`).
- lastTokenIn (line 54-60): right-to-left scan for the last token, cached in ctx.lastCleanForce (line 338).
- buildCheckoutIndex (line 64-82): nextForce and nextTerm arrays; term = unquoted `\n \r ; & | < >` or `#` after whitespace (line 78). `<` and `>` are terminators here, so redirections end the args today.
- cleanForces (line 83-98): reads words up to MAX_GIT_OPTIONS=12; a non-dash word returns ctx.lastCleanForce() > r[0] (line 92), so force tokens anywhere later in the text count; `--` returns false (line 89).
- checkoutDiscards (line 100-126): quotedForceWord (line 99) matched at line 111; redirection fd skipped at line 119 (`text[i]` is `<` or `>`); later line or `#` ends at line 117; checkoutForceIn (line 122) uses the index.
- restoreWord (line 137-150): like nextWord but returns null on newline (line 141) or `#` (line 148); Bash backslash-newline skipped (line 145).
- restoreDiscards (line 151-183): --staged, --worktree (longAbbrev), short group S/W, -s/--source takes a value.
- switchDiscards (line 184-197): uses restoreWord (line 187); quotedForceWord at line 192; words above 2 return false (line 193).
- gitWordEnd (line 201-265): word end for a git word; handles quotes, Bash ANSI-C, backslash; returns -1 if unparseable.
- gitScan clean-text quote handling: mentionLimit (line 354-368) limits a quoted mention to its closing quote; walk (line 370-396) runs rules before each word (line 376-380).
- Push rules (line 343-344) use aheadTable (line 318-326) to the end of the line (FORCE_TOKEN line 315, MAIN_TOKEN line 316).
- MAX_GIT_OPTIONS = 12 (line 21); GIT_TOO_COMPLEX reason (line 20); budget = 4n + 100000 (line 331).

## Patterns and conventions
- Rule table with optional argument reader: gitRules entries with 4th element (line 24-35), wired in gitScan (line 345).
- Sticky regex per rule (`iy` flags, lastIndex set at line 378/407); case-sensitive branch -D via lowerOnly (line 27-28, 377).
- Fully quoted words recognised by exact string compare (quotedForceWord, line 99) and by a sticky regex with lookahead (CHECKOUT_FORCE_TOKEN, line 52).
- Fail-closed convention: budget and MAX_GIT_OPTIONS overflow return GIT_TOO_COMPLEX or true (line 84-97, 124-125, 384).
- Reason texts: reset line 25, clean line 26, branch line 28 `Force-deleting a branch`, checkout/restore line 29 and 32 `Discarding local changes to files`, switch line 33, stash line 34, push lines 343-344 `Force push rewrites remote history...` and `Pushing directly to main/master`.
- Redirection handling precedent: checkoutDiscards line 119 skips `2>&1`-style fd words; no equivalent in clean, reset or restore readers.

## Tests
- Runner and command: node:test, `node --test roles/ hooks/` (from work/10/implement.md:10 and review.md:4); `node --test hooks/` runs only the guard suite.
- Layout: hooks/guard.test.js, helpers send/run/decisionOf/table at lines 6-14. Rows are `table('allow'|'ask', [commands], toolName)` with a `// ---- ACn` comment per block (line 18, 68).
- Closest example: hooks/guard.test.js:69-73 (ask table with `git clean -fd`, `git checkout .`, `git restore .`, `git reset --hard`). Allow rows for git: see table blocks near guard.test.js:71 onward.
- Guard test also reads env GUARD_SCRIPT (guard.test.js:6) to point at another script (used for BASE-vs-HEAD comparison, per plan AC10).

## Essential files
- hooks/guard.js (lines 20-35, 39-61, 83-197, 295-430)
- hooks/guard.test.js (lines 1-16, 68-73, plus the allow tables)
- work/86/plan.md (ACs and Assumptions)
- work/84/explore.md and work/84/design.md (prior checkout reader change, same functions)
- work/84/review.md (prior BASE-vs-HEAD fuzz run)
- roles/structure.test.js (only if roles change; no roles change expected)

## Out of scope
- none (the plan's Findings already list the partly quoted words, the push reach to end of line, and restore "--staged" quoted; those are not re-verified here)
