# Review #84
VERDICT: approve
## Checks
Round 2 (HEAD 68ef49f, round-2 code in 50f1e2f):
- `node --test <worktree>/hooks/` → 1061 tests, 1060 pass, 0 fail, 1 skipped (the skip was already there), 102 s
- `GUARD_SCRIPT=<BASE guard.js> node --test --test-name-pattern=84 hooks/guard.test.js` → 54 tests, 46 fail on BASE. That is every #84 ask row and ask timing row on both tools, including the new round-2 asks (`git checkout a b -f`, `a.js "x;y" -f`, `a.js -f 2>&1`, `-b feat origin/main a.js -f`). The 8 that pass are the allow tables, the allow timing rows and `git checkout main` + LF + `-f`, which already asks on BASE and is there to keep that behavior.
- Round 1's 14 everyday multi-command calls (both tools, including all 7 from the round 1 finding) → all allow on BASE and HEAD
- Differential fuzz BASE vs HEAD (in-process `maskMentions` + `decide`, both tools). The random generator was replaced with mulberry32 because round 1's LCG repeated in short cycles. Words: checkout/switch/clean/restore/reset/push, quoted and partly quoted force words, `2>&1`/`2>x`/`*>`/`>`/`<`, `#`, apostrophes, `;`/`&&`/`|`/`(`, `-fsSL`/`-First`/`-File`/`-Force`/`-rf`. Separators: LF, CRLF, `\`+LF, backtick+LF and backtick+CRLF, NBSP, U+2003. Seeds 1 (100k), 777 (60k) and 4242 (60k) gave 440k decisions → 0 weaker (no ask→allow, no deny→anything lower) and 35,230 stronger (allow→ask).
- Everyday corpus, generated: 24 checkout/switch branch forms (`-b`, `-B`, `-qb`, `--track`, `-t`, `--orphan`, `--detach`, `-`, `@{-1}`, `-C repo`, `--no-track`, `--recurse-submodules`, switch `-c`/`--detach`/`-`) × 9 redirections/comments × 14 follow-on commands with f-like flags (on the same line and on later lines) × both tools = 6,048 calls. 4 calls newly ask; all four are `git checkout -` followed by a new line (see Minor).
- 500 KB timing through the real HEAD script (child process, both tools, 20 inputs, 40 runs). Inputs: `checkout a b` repeated with and without `-f`; the same with `\`+LF, backtick+LF and NBSP; a 500 KB `-aaaa` letter run; ` -a`, ` -f` and ` "-f"x` repeated; unterminated `"-f` repeated; `-q x`; `main`+LF repeated + `-f`; `main 2>&1`; `-b x y`; `a b ;`; `a b #`; an apostrophe followed by `a b ; -f`; `-`+LF+`x y -f`; switch `"x"` + `"-f"`; `--pathspec-from-file=x`. Every run took 178–426 ms, under 2 s.
- Lint / build: the project has none

## Spec
- Issue: `git checkout <a> <b> -f` has ask rows → met (AC1 rows plus the round-2 rows, both tools; red on BASE)
- Issue: `git checkout --pathspec-from-file=…` has ask rows → met (AC2, 3 forms, red on BASE)
- Issue: quoted `-f` has ask rows → met (AC3 checkout before and after paths, AC4 switch; red on BASE)
- Issue: `-C`/`-B` rule or written decision → met in plan.md Assumptions and the code comment at guard.js:30, with allow rows (AC5). Posting it on issue #84 is still an SM step.
- Issue: everyday `git checkout <branch>` / `git switch <branch>` stay allowed → met. Round 1's Important is fixed (guard.js:117-123 and `checkoutForceIn` at :340). A second word on a later line, a `#` word, a redirection fd and the value of `-b`/`-B`/`--orphan` no longer count as paths, and the force lookup stops at the end of checkout's own arguments (`buildCheckoutIndex`, guard.js:64-82). All 7 cases from the finding have allow rows on both tools (guard.test.js:826-836). One rare leftover is under Minor.
- AC6: no existing test row edited or removed → met (the test diff only adds rows inside the #84 block)
- AC7: 500 KB timing → met (test rows plus my 40 timing runs). `buildCheckoutIndex` runs two linear passes, is built once per scan view, and each lookup after that is O(1).
- Nothing unrequested added → met
- No ask from BASE becomes no decision → met. The new `return false` paths (a later line or `#` while `words > 0`, and a redirection fd) only fire where BASE was already at its second commit word, or one word before a separator where `nextWord` returns null. So BASE returned false there too. The fuzz found 0 weaker.

## Findings
none

## Minor
- hooks/guard.js:112-117 `git checkout -` (previous branch), a bare `git checkout`, or a checkout with only options, followed by a new line whose command has an f-flag at its third word or later, now asks. Examples: `git checkout -` + LF + `npm ci -f`, `git checkout -` + LF + `Remove-Item dist -Recurse -Force`, `git checkout -q -` + LF + `git pull origin main -f`. All of these are allow on BASE, ask on HEAD. The cause: `-` takes the option branch, so `words` stays 0 and the later-line check does not fire. Then the next line's first two words count as commit words. This is rare. BASE already asks when the f-flag is the second word on that line (`git checkout -` + LF + `curl -fsSL …` asks on both). Possible fix: count a lone `-` as a non-option word (it is a branch name, `@{-1}`). Checked: `git checkout - a.js -f` and `git checkout - -f` would still ask.
- hooks/guard.test.js:837 missing space after a comma in the `asks([...])` list (`'... -f 2>&1','git checkout main\n-f'`).

## Knowledge candidates
- Checkout argument end: checkout's own arguments end at an unquoted newline, `;`, `&`, `|`, `<`, `>` or a `#` after whitespace. An unterminated quote hides every separator after it, so the check fails closed (seen: hooks/guard.js `buildCheckoutIndex`).
- Later-force lookup: once a git reader has passed a path word, it asks if a force token appears later. For clean the lookup covers the whole text (`ctx.lastCleanForce`). For checkout it stops at the argument end (`ctx.checkoutForceIn`) (seen: hooks/guard.js:83-98, :336-341).
- Guard view chain: git rules are scanned on the original text, then the continuation-joined view, then the `'"'"'` quote-idiom view, and the whole chain again on the PowerShell space view. The first reason wins (seen: hooks/guard.js `gitAskChain`, `gitAsk`).
- `GUARD_SCRIPT` env: points guard.test.js at another guard script. Useful to prove that new rows are red on BASE (seen: hooks/guard.test.js:6).

## Out of scope
- hooks/guard.js:39-47 `nextWord` ends the arguments at any separator, so options after a redirection are not read. Examples: `git checkout main a.js 2>x -f` and `git checkout main 2>x a.js -f` give no decision on both BASE and HEAD.
- hooks/guard.js:83-98 `cleanForces` has the same reach that round 1 found for checkout: `nextWord` crosses newlines and `ctx.lastCleanForce()` searches the whole text (found by reading the code, not run).
- `git checkout <commit> <path>` without `--` and without a force flag still gives no decision (plan.md Findings).
- Quoted option words in the other git rules (`git clean "-f"`, `git reset "--hard"`, restore, stash, push, switch `--discard-changes`) (plan.md Out of scope).
