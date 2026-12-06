# Review #86
VERDICT: approve
## Checks
- `node --test hooks/guard.test.js hooks/remove-replaced.test.js hooks/session-context.test.js hooks/statusline.test.js` (absolute paths) → 1421 tests, 1420 pass, 0 fail, 1 skipped (the existing status-line script comparison skip)
- `git diff --numstat BASE...HEAD -- hooks/guard.test.js` → 57 added, 0 deleted (no existing row edited or removed)
- Fuzz `node work/86/fuzz.js <BASE guard> hooks/guard.js 100000 7` (BASE = `git show b67a847:hooks/guard.js` in the reviewer scratch dir) →
  - Bash: ask→allow 2269, all clean exceptions, other 0; deny changes 0; allow→ask 8467; reason changes 298
  - PowerShell: ask→allow 2346, all clean exceptions, other 0; deny changes 0; allow→ask 8761; reason changes 287
- Same, seed 4242 → Bash: clean exceptions 2208, other 0, deny changes 0, allow→ask 8675. PowerShell: clean exceptions 2236, other 0, deny changes 0, allow→ask 8825.
- The same two seeds with a fixed copy of fuzz.js (see Minor 1) give identical counts, so the classifier bug hides no loss. I sampled 25 clean exceptions: every force token is after `;`, `&&`, `|`, `|&`, a line end or a continuation of the other dialect (e.g. `git clean main` + LF + LF + `git log --force`).
- Reason changes (seed 11, 30k): all are push main/master → Force push (a quoted `"--force"` is now read first), plus 1 restore "all local changes" → "local changes to files". All stay asks.
- allow→ask sample (seed 7): almost all are new reset `--merge`/`--keep`/`--hard`-after-path asks, quoted option words, or path-less `git restore >x` / `<x` (redirect target read as a path, fail closed, plan.md:52). None is an everyday form.
- 40 extra everyday forms, both tools (`git checkout -b f 2>/dev/null`, `git checkout main > /dev/null 2>&1`, `git switch -c feat origin/feat 2>$null`, `git clean -nd 2>&1 | head`, `git reset --soft HEAD~1; echo --hard`, `git restore --staged . 2>&1`, `git push -u origin feature 2>&1 | tail -3`, multi-line scripts, ...) → no new ask. The only changes are the two intended clean fixes (`git clean -n` + LF + `tail -f log`: BASE ask → HEAD allow).
- 500 KB timing through the real script, both tools, 15 inputs (the AC9 rows, plus `git reset ` + 500 KB of `x ` + `--merge` on one line, `git clean src ` + `2>x ` repeated + `-f`, backslash/backtick runs, an unterminated quote) → HEAD 108–350 ms, BASE 102–315 ms. All within the 2 s limit, with the expected decisions.
- Lint/build: none configured.

## Spec
- Options after a redirection ask (issue bullet 1, AC1) → met: `argWord` steps over `<`/`>`/`>&`/`&>`, and `buildArgIndex` no longer ends at `<`/`>` (guard.js `buildArgIndex`, `argWord`). Rows are in `#86 ... ask (local changes / untracked)` on both tools, and I re-ran them green.
- `git clean` stops reading at the end of its own arguments (issue bullet 2, AC2, AC3) → met: `cleanForces` uses `ctx.argEnd` and `ctx.tokenIn(CLEAN_FORCE_TOKEN, …)`, and `lastCleanForce` is gone. Covered by the AC2 allow rows and the AC3 ask rows, including the Bash `\`+LF and PowerShell backtick+LF/CRLF continuation rows.
- Quoted option words (issue bullet 3, AC5, AC6) → met in the clean, reset, branch, checkout-dot, restore, switch, stash and push rules. Every form is a test row.
- Reset `--hard`/`--merge`/`--keep` anywhere in reset's own arguments (AC7, user-approved extra scope) → met: two token-table rules, no word loop, so the existing 500 KB `git reset x` allow row holds.
- Quiet forms and no edited rows (AC8) → met (allow rows; 0 deletions in the test diff).
- 500 KB linear (AC9) → met (5 timedRun rows per tool plus my own timings above).
- BASE-vs-HEAD fuzz shows no ask turned into an allow outside the clean exception (AC10) → met: I re-ran two seeds and found 0 other losses on both tools.
- Unrequested additions → none beyond the reset extension, which the user approved in plan.md Answers.
- Deviation 1 (two reset rules so `--hard` keeps its old reason) → accepted. It keeps the existing "same reason" row and the reason text unchanged, as plan.md:30 asks.
- Deviation 2 (PowerShell `psContinuationAt` keeps counting a line-end backtick as a word for path-less restore and `checkout --`) → accepted. It only keeps BASE asks (`git restore` + backtick + LF still asks on both versions; `git restore --staged` + backtick + LF still allows). It affects only commands git rejects anyway.
- Deviation 3 (`-s`/`--source` without a value returns `paths && (!staged || worktree)`) → accepted. It only adds asks (`git restore a.js -s`: BASE allow → HEAD ask), and git rejects that command, so nothing runs. `git restore --staged a.js -s` stays allow.
- Deviation 4 (the fuzz ignores an `-e`/`--exclude` value and a quoted word with a glued other-dialect continuation char) → accepted. Neither is a clean force token. See Minor 1 for a separate bug in the same function.

## Findings
- none

## Minor
- work/86/fuzz.js:86-87: in `cleanTag`, the Bash continuation test `x.t === '\<LF>'` is a JS line continuation inside a string literal, so it compares against `''`. As a result, every Bash `\`+LF continuation counts as a separator, and a loss whose only force token comes after a Bash continuation would be filed as a clean exception. A fixed copy (`'\\\n'`, as on line 92) gives identical counts on seeds 7 and 4242, so no loss was hidden. Fix the literal before reusing the script.
- hooks/guard.js `buildArgIndex`: the shared end does not know PowerShell inline block comments or escaped quotes. On PowerShell, `git clean src <# n #> -f` is now allow (BASE asked); git receives `-f`. On both tools, `git clean src \"x" ; " -f` (Bash) or `` git clean src `"x" ; " -f `` (PowerShell) is now allow (BASE asked). This is the #84 checkout model the spec asked clean to share (`git checkout main a.js <# n #> -f` already allows on BASE), and both forms are contrived. Candidate for a follow-up issue.

## Knowledge candidates
- Clean exception: the only ask→no-decision change a git-rule fuzz may show, a `git clean` whose every force token lies after the end of clean's own arguments (seen: work/86/plan.md Answers Q1, AC10).
- In-process guard judge: load guard.js in a `vm` context with a stub `process`, then run `maskMentions(cmd, dialect)` → `decide(text ?? cmd, ps)`, the way the stdin handler does (seen: work/86/fuzz.js `load`).
- Shared argument end: unquoted non-continuation line end, `;`, `|`, `&` outside a redirection, or `#` after whitespace; redirections do not end it (seen: hooks/guard.js `buildArgIndex`).

## Out of scope
- The checkout reader has had the same block-comment / escaped-quote blind spot since #84 (`git checkout main a.js <# n #> -f` allows on BASE and HEAD), hooks/guard.js `buildArgIndex`.
- Push rules still look ahead to the end of the line (plan.md Findings), hooks/guard.js `FORCE_TOKEN` / `aheadTable`.
- Partly quoted option words (`-"f"`, `--"hard"`) still hide options in every git rule (plan.md Findings).
