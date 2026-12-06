# Explore #84
## Entry points
- hooks/guard.js main (guard.js:~790-800): switch on tool name, routes Bash and PowerShell command text into the git scan (`gitScan`, rules list at guard.js:24-34).
- gitRules array (guard.js:24-34): per-keyword rules; `checkout\s` (guard.js:30) calls checkoutDiscards, `switch\s` (guard.js:32) calls switchDiscards.
- Reasons: "Discarding all local changes" (guard.js:29), "Discarding local changes to files" (guard.js:30), "git switch --discard-changes / --force discards local changes" (guard.js:32).

## Touched code
- hooks/guard.js:20-21: GIT_TOO_COMPLEX reason and MAX_GIT_OPTIONS = 12.
- hooks/guard.js:37-46: isSep and nextWord. nextWord skips `\s` and stops at separators; it does not stop at newline and does not parse quotes, so a word like `"-f"` is returned raw with its quotes.
- hooks/guard.js:74-87: checkoutDiscards. Returns true on `-f`/`--force` (via forceWord 'b') only when it is an option word; returns false at a second non-option word (`++commits > 1`, guard.js:84); returns `nextWord(...) !== null` at `--` (guard.js:81). Path words are counted as commits, so `git checkout main a.js -f` stops at `a.js` (guard.js:84) and never reads `-f`. A quoted `"-f"` starts with `"`, so it is treated as a commit word, not an option.
- hooks/guard.js:88-96: longAbbrev(w, full) (needs w[1]==='-' and length>=3), forceWord(w, valueLetter): `--force` prefix or short group containing f before the value letter (b for checkout guard.js:83, c for switch guard.js:154).
- hooks/guard.js:145-157: switchDiscards. Uses restoreWord (guard.js:98-111, stops at newline and `#`). Up to 2 non-option words are allowed (guard.js:153); `--` returns false (guard.js:152); returns true on `--discard-changes` prefix or forceWord(w,'c') (guard.js:154). A quoted `"-f"` is a non-option word here, counted at guard.js:153.
- hooks/guard.js:161-~330: gitWordEnd (quote/backslash/backtick aware word end). Used by the scan walk (guard.js:324-350), which treats a word starting with a quote followed by `-` as an option (guard.js:336). The rule list is tested at each word position (guard.js:330-334); the checkout/switch argument readers run only after the keyword match at that position.
- hooks/guard.js:354-364: wordScan fallback when a word cannot be parsed; tests rule hits at each whitespace-separated word start.
- hooks/guard.js:338: `++options > MAX_GIT_OPTIONS` returns GIT_TOO_COMPLEX in the walk (only for option words).
- hooks/guard.js:98-111 restoreWord vs nextWord: restore's word reader stops at newline and comment; checkout/switch use restoreWord (switch) or nextWord (checkout). checkoutDiscards therefore reads past a newline (guard.js:77 uses nextWord).

## Patterns and conventions
- Rule tuple `[regex, reason, lowerOnly?, ahead?]`: sticky regex at word position, optional argument reader. Seen at guard.js:24-34.
- Argument readers return bool (ask or not) and are capped by MAX_GIT_OPTIONS loop bounds: guard.js:59, 76, 119, 147.
- Fail closed comment: guard.js:15-19 and restoreDiscards comment guard.js:116-118 (words after paths may only add an ask).
- Shared helper for "quoted whole word" does not exist yet; quoting is handled only in gitWordEnd (guard.js:161) and walk (guard.js:336).
- Existing decisions for `git checkout` and `git switch` in tests: guard.test.js:637 (allow: `git checkout main`, `git checkout -b x`, `git checkout x`), guard.test.js:770 (allow: `git checkout main`, `git checkout -b fix-login`), guard.test.js:776 (allow: `git switch main`, `git switch -c feature`).

## Tests
- Runner and command: node:test (guard.test.js:1 `require('node:test')`). No package.json found in the worktree; the run command is not stated in the files I read (unknown; likely `node --test hooks/guard.test.js`, not verified).
- Layout: hooks/guard.test.js, one file. Helpers: run/send (guard.test.js:7-8, spawns guard.js with JSON on stdin), decisionOf/reasonOf (guard.test.js:9-12), table(expected, commands, tool) (guard.test.js:13), sameAsk (guard.test.js:229), timedRun (guard.test.js:286, 2 s limit), KB500 and rep/rep78 repeat helpers (guard.test.js:610 and the #78 block).
- Both tools: loops `for (const tool of ['Bash', PS])` (guard.test.js:618 and #78 block near guard.test.js:733-801).
- Closest example: #76 block, guard.test.js:607-641 (askLocal helper at guard.test.js:612-616 checks decision 'ask' and reason includes 'local changes'; checkout rows at guard.test.js:636-637). #78 block (guard.test.js:733-801) has checkout -f rows at guard.test.js:765-771 and switch rows at guard.test.js:772-777.

## Essential files
- hooks/guard.js (lines 20-160 and 324-365 first)
- hooks/guard.test.js (lines 1-20, 229-300, 607-641, 733-801)
- work/84/plan.md (AC1-AC7, Assumptions)
- work/84/issue.md (spec)
- README.md (guard overview, hooks listing)

## Out of scope
- hooks/guard.js:26 and 29-33: the plan already lists quoted options on clean/reset/restore/stash/push as uncovered; no further finding.
- none beyond the plan's Findings section (guard.js:~36-47 has no other finding I checked).
