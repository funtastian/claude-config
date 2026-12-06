# Explore #78
## Entry points
- stdin handler (hooks/guard.js:911-922): accumulates `raw += d` per chunk, JSON.parse, maskMentions, then decide(text, ps); respond() on a decision
- decide / gitAsk (hooks/guard.js:213): runs gitScan on original text, then joinContinuations view, then quoteIdiomView view
- gitScan (hooks/guard.js:237): scans each `git` match (regex `\bgit(\.exe)?\s+`, line 239) with walk(); budget 4n+100000 (line 240)
- git rule table (hooks/guard.js:24-32): reset --hard, clean (cleanForces), branch -D, checkout ., checkout (checkoutDiscards), restore (restoreDiscards)
- push rules (hooks/guard.js:244-245): force and main/master, using aheadTable (line 227)

## Touched code
- hooks/guard.js:36-44 nextWord: word split uses JS `/\s/` (Unicode spaces incl. NBSP). Used by cleanForces, checkoutDiscards, restoreWord.
- hooks/guard.js:115 isSpace: ASCII-only set (space, tab, LF, CR, VT, FF). Used by gitWordEnd (line 123, 170-176) and isCleanText path (line 265-266). So a Unicode space is a word break for nextWord but not for gitWordEnd.
- hooks/guard.js:224 FORCE_TOKEN `/\s(--force|-f)(\s|$|\)|")/iy`: used by the push force lookahead (line 244); uses `\s`.
- hooks/guard.js:45 shortLetters; 46-60 cleanForces: stops on `--`, a word starting `--force` (line 53), or a short group with f/F (56); `-e`/`--exclude` takes a value (57). Reads a word only up to MAX_GIT_OPTIONS=12 (line 21, 47); a non-option word returns false (line 54), so options after a path are not seen.
- hooks/guard.js:61-72 checkoutDiscards: counts non-option words; more than one commit-ish word returns false (line 69); `--` followed by a word returns true (68). No flag check for -f/--force (no match in lines 61-72).
- hooks/guard.js:73-82 restoreWord: like nextWord, but a newline or `\r` ends the args (77) and `#` starts a comment (80).
- hooks/guard.js:83-114 restoreDiscards: flags `--staged` (100), `--worktree` exact (101), `-s`/`--source` takes a value (102), short group letters S/W (105-110). A non-dash word sets paths=true (96-98) and returns after the loop (92, 95). No handling of `--pathspec-from-file` (any `--` word not listed is ignored, line 103 branch only for short groups).
- hooks/guard.js:469-472: PREFIX_WORDS, GIT_OPT_VALUE (`-c`, `--git-dir`, `--work-tree`, `--namespace`), GIT_OPT_FLAG regex.
- hooks/guard.js:500-541: prefix loop after `git` (gitOpts, optValue, valueEnd state); 594-600 the `git` case reads -C/--git-dir/--work-tree values.
- Stdin: no `setEncoding` in hooks/guard.js:911-922, so each chunk is turned into a string separately before `+=`.
- No stash or checkout -f rules exist yet: the rule table (lines 24-32) and the push rules (244-245) have no entries for `stash`, `switch`, or `checkout -f`.

## Patterns and conventions
- Rule row: [sticky regex, reason, lowerOnly, argsReader] in gitRules (hooks/guard.js:24-32); reasons are plain strings, shared reasons reused (e.g. 'Discarding local changes to files' at line 30-31).
- Argument reader returns a boolean; word scan bounded by MAX_GIT_OPTIONS (hooks/guard.js:21) and fails closed with GIT_TOO_COMPLEX (line 20, 285).
- Fail-closed comments: hooks/guard.js:14-19, 87-89.
- Reason texts are plain strings; a rule that ends a walk returns the reason (walk, line 280).
- Quote and unparseable handling: gitWordEnd returns -1 for unparseable word (hooks/guard.js:117-119).

## Tests
- Runner and command: node:test (guard.test.js:1-2); run via `node --test hooks/guard.test.js`, inferred from the import, not checked (no Bash tool in this run; no package.json read).
- Layout: one file hooks/guard.test.js. Helpers: send (line 7) spawns the guard via spawnSync with a string as stdin; run (line 8) builds the Bash or PowerShell JSON; decisionOf (line 9); table (line 13); reasonOf (line 228); sameAsk (line 229).
- Closest example: hooks/guard.test.js:236-252 (sameAsk rows for push/reset/clean/checkout .), table rows at lines 70-78 (ask list), 337 (ask list). Tool loop for Bash and PowerShell at lines 542-568.
- Timing tests: timed (line 214), timedRun (line 286), scanTimed (line 378); 500 KB input rows use a 2 s limit.
- Stdin chunk test: none seen; send() passes the whole string in one spawnSync input.

## Essential files
- hooks/guard.js (lines 13-82, 115-125, 213-246, 469-545, 911-922)
- hooks/guard.test.js (lines 1-16, 70-80, 228-260, 337, 542-568)
- work/78/plan.md (AC1-AC10)

## Out of scope
- CONTEXT.md is absent from the worktree; the issue spec file (work/78/issue.md) was not read.
- Nothing else noticed; none found.
