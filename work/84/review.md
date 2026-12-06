# Review #84
VERDICT: changes-requested
## Checks
- `node --test <worktree>/hooks/` → 1033 tests, 1032 pass, 0 fail, 1 skipped (the skip was already there), 118 s
- `GUARD_SCRIPT=<BASE guard.js> node --test --test-name-pattern=84 hooks/guard.test.js` → 38 of 44 #84 rows fail on BASE (all ask rows and the 4 ask timing rows, both tools); the 6 that pass are the allow rows and allow timing rows. So the regression rows really fail without the fix.
- Differential fuzz BASE vs HEAD (in-process `maskMentions` + `decide`, Bash and PowerShell, random git/checkout/switch/clean/restore/reset/push words, quoted and partly quoted force words, `;`/`&&`/`|`/`(`, newlines, `\`+LF and backtick+LF continuations, NBSP and U+2003 for the PowerShell space view; seeds 1 (100k) and 777 (30k), 260k decisions) → 0 weaker (no deny→ask/allow, no ask→allow), 2049 stronger (allow→ask)
- Fixed list of everyday single commands (`git checkout|switch [-b|-c|-q|--track|--detach|-B|-C] <branch>` × 13 branch names × tails `''`, `&& npm test`, `; git status`, `\ngit log -1`, ` 2>&1`, `| cat`, both tools) → all allow on BASE and HEAD
- 500 KB timing through the real HEAD script, both tools (12 inputs: `checkout a b` repeated with and without `-f`, with NBSP, with `\`+LF and backtick+LF, a 500 KB `-aaaa…` letter run, ` -a` repeated, unterminated `"-f` repeated, `checkout -q x`, `switch "x"` + `"-f"`, `--pathspec-from-file=x`) → every one 127–356 ms, under 2 s
- Lint / build: the project has none

## Spec
- Issue: `git checkout <a> <b> -f` has ask rows → met (AC1 rows, both tools; red on BASE)
- Issue: `git checkout --pathspec-from-file=…` has ask rows → met (AC2, 3 forms)
- Issue: quoted `-f` has ask rows → met (AC3 checkout before and after paths, AC4 switch)
- Issue: `-C`/`-B` rule or written decision → met in the plan (plan.md Assumptions) and as a code comment (guard.js:30), with allow rows (AC5). Posting it on issue #84 is still open; that is an SM step.
- Issue: everyday `git checkout <branch>` / `git switch <branch>` stay allowed → wrong when other commands share the tool call (see Findings). Single commands are met (AC6 rows plus my everyday list).
- AC6: no existing test row edited or removed → met (the test diff only appends the `#84` block)
- AC7: 500 KB timing → met (test rows plus my own timings)
- Nothing unrequested added → met
- No ask from BASE becomes no decision → met (code only adds `return true` paths and turns one `return false` into a lookup that can only be true; fuzz found 0 weaker)

## Findings
- [Important] hooks/guard.js:90 (with `nextWord` at :39-47 and `CHECKOUT_FORCE_TOKEN` at :52): everyday branch checkouts now ask whenever the same tool call has a later line, or a redirection, followed by anything that looks like an f-flag. `nextWord` reads across newlines, and a redirection's fd (`2` in `2>&1`) counts as a word, so the next line's command name or the `2` becomes the second "commit" word. The later-force lookup then searches the rest of the whole text, and the token matches common flags: `curl -fsSL`, `rm -rf`, `tail -f`, `--forceExit`, PowerShell `-First`/`-File`/`-Force`/`-OutFile`, and even ` -f` inside a commit message. These calls give no decision on BASE and ask on HEAD (each checked):
  - `git checkout main 2>&1 | Select-Object -First 5` (PowerShell)
  - `git checkout main` + LF + `git log --oneline | Select-Object -First 5` (PowerShell)
  - `git checkout -b feat` + LF + `Get-ChildItem -File` (PowerShell)
  - `git checkout main 2>&1 && curl -fsSL https://example.com -o x` (Bash)
  - `git checkout main` + LF + `rm -rf dist` (Bash)
  - `git checkout -b fix/x` + LF + `git add -A` + LF + `git commit -m "guard: ask on -f after paths"` (Bash)
  - `git checkout -b feat origin/main && npm test -- --forceExit` (Bash)
  
  The same calls with `git switch`, or with `;` instead of a newline, stay quiet. Plan Assumptions only allow a later `-f` to ask after `git checkout <path>`. None of these has a path; the second word is a following command or an fd. → Only consult `ctx.lastCheckoutForce()` when the second non-option word is a real argument of this `checkout`:
  - not after an unquoted newline or `#`, the way `restoreWord` already ends the arguments for switch/restore;
  - not a redirection fd (a word directly followed by `<` or `>`);
  - not the start point of `-b`/`-B`/`--orphan` (`checkout -b x origin/main`).
  
  Keep the BASE behavior of reading option words across the newline (`git checkout main` + LF + `-f` asks on BASE) so that no ask becomes no decision. Add allow rows for the cases above, both tools. (confidence 85)

## Minor
- hooks/guard.js:52 The four quoted alternatives repeat the same `(?![^\s;&|()<>])` lookahead. One shared group, e.g. `(?:"-f"|'-f'|"--force"|'--force')(?![^\s;&|()<>])`, would be shorter and keep the same behavior.

## Knowledge candidates
- Later-force lookup: once a git reader has passed a path word, it asks if a force token appears anywhere later in the text, found by one cached right-to-left pass per scan (seen: hooks/guard.js `lastTokenIn`, `ctx.lastCleanForce`, `ctx.lastCheckoutForce`).
- Guard view chain: git rules are scanned on the original text, then the continuation-joined view, then the `'"'"'` quote-idiom view, and the whole chain again on the PowerShell space view (Unicode breaks → space); the first reason wins (seen: hooks/guard.js `gitAskChain`, `gitAsk`).
- Deny before ask: `decide` runs the deny list and the delete scan before the git ask rules, so a git rule change can never turn a deny into an ask (seen: hooks/guard.js `decide`).
- `GUARD_SCRIPT` env: points guard.test.js at another guard script, useful to prove rows are red on BASE (seen: hooks/guard.test.js:6).

## Out of scope
- hooks/guard.js:70 `cleanForces` has the same reach as the checkout lookup on BASE: `nextWord` crosses newlines, so `git clean -n` + LF + a later command with an f-flag reaches `ctx.lastCleanForce()` (found by reading the code, not run).
- `git checkout <commit> <path>` without `--` or a force flag still gets no decision (plan.md Findings).
- Quoted option words in the other git rules (`git clean "-f"`, `git reset "--hard"`, restore, stash, push, switch `--discard-changes`) (plan.md Out of scope).
