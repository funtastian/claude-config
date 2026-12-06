# Review #19
VERDICT: changes-requested
Round 4. Round 3 review was 400cd82, and the fix under review is 8d5ccec. This file replaces the round 3 review.

## Checks
- `node --test hooks/` → 291 tests, 290 pass, 0 fail, 1 skip (statusline PC script absent, pre-existing)
- `node --check hooks/guard.js` → ok. guard.js still has no `require` (self-contained, design Constraints).
- lint / build → none configured in this repo
- `git status --short` → clean worktree
- Timing probes (scratchpad r4/probe.js and r4/timing.js; each guard run through `spawnSync` with a 10 s kill; the base guard was read with `git show 74b3b9e:hooks/guard.js`). About 500 KB each, new guard vs BASE:
  - `git -C ` + 256 K backticks + `reset --hard` (PowerShell) → ask 74 ms. Bash `\"` x 128 K → ask 78 ms. PowerShell `` "` `` x 128 K → ask 71 ms.
  - `$(a ` x 128 K → ask 79 ms. `'a` and `` `a `` x 57 K starts → ask (too complex) 94 / 67 ms. `git -C "` + `git -C ` x 73 K + `"` → ask 74 ms. `git -C "a\" ` x 43 K + `reset --hard` → ask 153 ms.
  - `git -C ` + 500 KB word + `status` → allow 89 ms. Long whitespace runs → 83 to 95 ms, except `(git -C x push + 1000 spaces) x 500` → 685 ms (BASE 85 ms).
  - Not linear: the push rules. `'git -C push '.repeat(n)`: 25 / 50 / 100 / 200 / 500 KB → 204 / 604 / 2 131 / 8 347 ms / killed at 10 s (BASE about 75 to 126 ms at every size). `git --no-pager push ` repeated: 100 KB → 1 338 ms, 200 KB → 5 119 ms (BASE 79 / 88 ms). The pre-existing `git push x ` repeated: 200 KB → 8 867 ms (BASE 6 839 ms). The root cause is the pre-existing `push\b.*` rules (see Out of scope). The scan itself is linear.
- Fail-closed probes (scratchpad r4/regress.js):
  - Unterminated `"`, `'` and `$(` after `-C` → ask (too complex). 12 x `-C x` + `reset --hard` → ask with the specific reason. 13 x `-C x` → ask (too complex).
  - Lone backtick → ask (reset reason).
- Regression probes against BASE (r4/regress.js, r4/multi.js): every BASE ask/deny row keeps its decision. Specific reason texts are unchanged for single-rule commands. `--force-with-lease`, `clean -n`, `branch -d`, `GIT branch -D` and `checkout ./src` stay allow.
- Fuzz (r4/fuzz.js): 1 200 random git token strings, 3/4 Bash and 1/4 PowerShell. Result: 0 cases where BASE asks/denies and the new guard allows, 0 kills, 26 new asks.
- PowerShell grouping probe (r4/ps.js): `git -C (git rev-parse --show-toplevel) push --force origin feature` → **allow**. `git -C (Join-Path $HOME repo) reset --hard` → **allow**. `git -C (Get-Location) reset --hard` (no space inside) → ask. The round 3 guard gives the same results.

## Spec
- AC1 force push after `-C` (`--force`, `-f`), same reason → met (gitRules guard.js:21, sameAsk tests)
- AC2 `-C ../repo reset --hard [HEAD~1]` → met
- AC3 `-c k=v` → met
- AC4 `--git-dir=` / `--git-dir <p>` → met
- AC5 `--work-tree=` / `--work-tree <p>` → met
- AC6 `--no-pager` → met
- AC7 several options with a quoted path, `-C status reset --hard`, chained command → met
- AC8 force-with-lease unprompted with and without options → met
- AC9 push main, clean -fd, branch -D, checkout . after `-C` → met (branch -D still case-sensitive: 'y' flag plus lowercase-`git` check, guard.js:25, :85)
- AC10 harmless commands with options stay unprompted → met
- Round 3 Important (exponential backtracking on backticks) → met. The regex prefix is gone. The new timing tests and the probes above all answer within about 150 ms, and red rows were confirmed on the round 3 guard in the round 3 review.
- Round 3 Minor (too-complex reason wins over the specific one) → met within a single git command (12 x `-C x` + `reset --hard` shows the reset reason)
- Plan Expected ("Global git options between git and the subcommand do not change the guard's decision") and Assumption ("If it is unclear whether a token in front of the subcommand is an option or the subcommand itself, the guard asks") → wrong for PowerShell parenthesized option values. See Findings.
- Reason texts of existing rules unchanged; deny rules untouched → met

## Findings
- [Important] hooks/guard.js:58 (gitWordEnd) The scan reads `$(` ... `)` as one opaque word, but not PowerShell's plain grouping `( ... )`. The scanner reads `git -C (git rev-parse --show-toplevel) push --force origin feature` as follows: `(git` is the value of `-C`, and `rev-parse` is the subcommand, so it stops at guard.js:96 before it reaches `push`. The result is allow, with no prompt. `git -C (Join-Path $HOME repo) reset --hard` is also allow. In PowerShell, `( ... )` is the usual way to pass a computed argument, and the guard already treats this dialect specially (the `ps` flag, backtick escapes, PowerShell tests). So a dangerous command gets through with an option in front of the subcommand. That breaks the plan's Expected and its "when unclear, ask" Assumption, and the stance "never let a real dangerous command through". It is not a regression against BASE (BASE misses every `-C`), and the round 3 guard behaves the same.
  → In gitWordEnd, when `ps` is set and the word reaches a `(` (the same place `$(` is handled), read up to the matching `)` and count nesting depth in the same single pass. If there is no matching `)`, return -1 so the scan fails closed. Add PowerShell `table('ask', ...)` rows for the two commands above, plus an allow row such as `git -C (Get-Location) status`. (confidence 80)

## Minor
- hooks/guard.js:16 The comment says "No regex backtracking is involved", and implement.md says the scan is linear. That is true of the word scan but not of the rule tests. The sticky `push\b.*` rules still run `.*` to the end of the line at every candidate `push` word, and the budget (guard.js:100) does not count that work. See the timing numbers in Checks and Out of scope. The comment should say so, or the push tests should be charged to the budget.
- hooks/guard.js:84 When a call holds several risky git commands, the reason is now taken from the first one in the text, not from the first rule in the old table order. `git reset --hard && git push --force` now shows the reset reason (BASE: force push), and `git checkout . && git branch -D x && git clean -f` now shows "Discarding all local changes" (BASE: clean). The decision is unchanged. No criterion covers this.
- hooks/guard.js:99 New false-positive class (the plan accepts unneeded prompts). An unparseable word after a `git -<x>` mention in text that is not masked now asks "too complex". Examples: `git -C ../repo commit -m "$(cat <<'EOF' ... git -C, doesn't ... EOF)"` and `git log --grep "git -C it's"` both ask, while BASE and the round 3 guard allow them. The first form is common in worktree flows. This is tied to the masker limit listed in design.md Out of scope.
- hooks/guard.js:96 A quoted option word is read as the subcommand: `git "-C" ../repo reset --hard` and `git '--no-pager' reset --hard` → allow. Bash ANSI-C quoting can also shift the scanner's quote parity: `git -C $'a\'' reset --hard # '` → allow. These are unlikely in practice, and BASE allows them too.

## Out of scope
- hooks/guard.js:21-22 (pre-existing rule bodies, unchanged from BASE) `push\b.*\s(--force|-f)(\s|$)` and `push\b.*\b(main|master)\b` scan to the end of the line at every `push` word, so many pushes on one line cost quadratic time. On BASE, `git push x ` repeated takes 6.8 s at 200 KB. Because this item makes `push` reachable after options (which the spec requires), `git -C push ` and `git --no-pager push ` repeated now hit the same cost: 8.3 s and 5.1 s at 200 KB, over 10 s at 500 KB. The hook timeout is 15 s (cloud/settings.json:22). Suggest a follow-up issue: memoize a failed push test per line, since a failure at position p implies a failure at every later p' on the same line, or precompute the last tail match per line.
- hooks/guard.js (pre-existing) A line continuation hides the subcommand (`git \<newline> push --force`). `git.exe` is not matched by `\bgit\s+`.
- hooks/guard.js (pre-existing, listed in design.md) `isTextCommand` only masks `git commit` when `commit` is word 2.
- hooks/guard.js:4 header comment (pre-existing, listed in design.md) does not list all ask rules.
