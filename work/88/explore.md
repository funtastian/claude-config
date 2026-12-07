# Explore #88
## Entry points
- gitAsk (hooks/guard.js:359): git entry; runs gitAskChain on the text, then on the PS-space view. Called from the main path at guard.js:995.
- gitAskChain (hooks/guard.js:347): gitScan on the original text, then on joinContinuations (350) and quoteIdiomView (353) only if no reason yet.
- gitScan (hooks/guard.js:380): finds `git` words (regex at 382), builds ctx, runs the rules list (400-404) and walk (428) per match; wordScan fallback (458).
- walk (hooks/guard.js:428): skips global options (`-C`, `-c`, `--git-dir`...), tests rules at each word, stops at the subcommand word ('sub').
- Rule list gitRules (hooks/guard.js:24-38): reset, clean, branch -D, checkout/restore `.`, checkout, restore, switch, stash drop/clear.

## Touched code
- nextWord (hooks/guard.js:42): splits a word at whitespace and isSep (`; & | ( ) < >`); no quote handling. Used by the regex-era readers.
- argWord (hooks/guard.js:107): skips line continuations (Bash `\`+LF at 113; PS backtick+LF/CRLF at 114-115) and redirections (116-117), then calls nextWord.
- gitWordEnd (hooks/guard.js:253): end of one word with quotes/escapes. Bash `\` skips next char (305); `"` span treats `\` as escape (264-268); `$'...'` at 272; `'...'` at 281; PS backtick escapes at 304; `$(...)` and PS `(...)` opaque (285).
- buildArgIndex (hooks/guard.js:64): nextTerm[p] = next argument end. Quotes hide separators (73); line end, `;`, `|`, `&` (not in `2>&1`/`>&`), `#` after whitespace are terms (79-88). A backslash/backtick before `;`, `|`, `&` is not handled (no escape check on those chars). A PS `<# ... #>` has its `#>` preceded by a space, so it is a term at line 88 (read from code, not run).
- nextTokenTable (hooks/guard.js:95): nearest token start per position, one right-to-left pass.
- cleanForces (hooks/guard.js:134), checkoutDiscards (154), restoreDiscards (190), switchDiscards (230): argument readers; each stops at ctx.argEnd(i) or its own words; use argWord and quotedContent (129).
- Token regexes: CLEAN_FORCE_TOKEN (54), CHECKOUT_FORCE_TOKEN (56), RESET_HARD_TOKEN (58), RESET_MERGE_TOKEN (59); all require one leading `\s`.
- Push rules: FORCE_TOKEN (hooks/guard.js:367), MAIN_TOKEN (368, `\b(main|master)\b`), aheadTable (370-378): lookahead to the next line terminator, not to the argument end. This is the push false-ask path (guard.js:401-402).
- gitWordEnd is called from walk (443) with the limit; wordScan (458-476) tests rules at each whitespace word when a word is unparseable.
- Helpers: quotedForceWord (153), forceWord (183), longAbbrev (182), shortLetters (51), quotedContent (129), psContinuationAt (124), isSpace (250).
- Input normalisation before git: joinContinuations (320), quoteIdiomView (342), PS_BREAKS view in gitAsk (358-363).
- isCleanText (hooks/guard.js:709): used by the mention limit (413) and the delete scan; rejects backtick (716) and typographic quotes (714), so PS backtick text is never "clean" for gitScan's mention logic.
- Budget and limits: MAX_GIT_OPTIONS = 12 (21), budget at 383 and 447-448, GIT_TOO_COMPLEX (20).

## Patterns and conventions
- Rule tuple `[regex, reason, lowerOnly, argsFn]`: gitRules (hooks/guard.js:24-38), walked at 434-438 and 463-467. Sticky regexes (`iy`) tested at a position.
- Reason texts are fixed strings: e.g. 'git clean -f permanently deletes untracked files' (guard.js:29), 'Force push rewrites remote history ...' (401). Keyword checks in the plan match these.
- Shell dialect via `ps` flag: esc char is `` ` `` (PS) or `\` (Bash) (buildArgIndex 66, gitWordEnd 253-305).
- Linear-time pattern: per-text tables built in one pass (aheadTable 370, nextTokenTable 95, buildArgIndex 64), charged to a budget (383).
- Test helpers: decisionOf (guard.test.js:9) maps stdout to permissionDecision, no stdout = 'allow'; table(expected, commands, tool) at 13 creates one node:test per command; sameAsk (229) compares a prefixed form with its plain form.
- Known-limit rows: existing examples at guard.test.js:855, 856, 968 (comments say "known limit: see #81" or no issue number).

## Tests
- Runner and command: node:test (guard.test.js:1-2), spawning hooks/guard.js per command (guard.test.js:6-8, env GUARD_SCRIPT overrides the path). Exact npm/node command: not verified (package.json not read).
- Layout: all git rows in hooks/guard.test.js, sections by issue number (e.g. `#19` at 227, `#19 round 4` at 285 with timing rows).
- Closest example: hooks/guard.test.js:229-260 (sameAsk and git global-option rows); timing example hooks/guard.test.js:285 (#19 round 4, < 2 s rows).
- Git rule expectations: table('ask', ...) at guard.test.js:337; table('allow', ...) with git rows around 78 and 258.
- Differential fuzz: work/86/fuzz.js; load(file) at line 7 runs BASE and HEAD in a vm; generator gen at 59; cleanTag at 79 decides clean-force exceptions per tool; entry at 100 reads argv [base, head, count, seed].

## Essential files
- hooks/guard.js (lines 13-40, 42-135, 253-378, 380-488, 709-730, 995 call site)
- hooks/guard.test.js (lines 1-20, 227-300, 337, 855-856, 968)
- work/86/fuzz.js (lines 1-20, 45-100)
- work/88/plan.md (AC1-AC10, Assumptions 51-66)

## Out of scope
- work/86/fuzz.js:86 `x.t === '\` + newline + `'` is a JS string line continuation, so it compares with '' (not backslash+LF). Line 92 uses '\\\n' correctly. This is the broken Bash continuation literal already listed in plan.md Findings.
- hooks/guard.js:367 FORCE_TOKEN has no short group with f and no `+` refspec (`-uf`, `+feature`); already listed in plan.md Findings.
