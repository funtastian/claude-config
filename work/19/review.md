# Review #19
VERDICT: changes-requested
Round 3 (round 2 review was 68b18db; fix under review d462589; this file replaces the round 2 review).

## Checks
- `node --test hooks/` → 273 tests, 272 pass, 0 fail, 1 skip (statusline PC script absent, pre-existing)
- lint / build → none configured in this repo
- `git status --short` → clean worktree
- Cap probe (scratchpad r3/probe.js, spawns hooks/guard.js), Bash unless noted:
  - 13 x `--no-pager` + `reset --hard` → ask; 7 x `-C a` + 7 x `--no-pager` + `push -f` → ask; 13 x `-c "k=v w"` + `reset --hard` → ask
  - 30 x `-C "C:\r\"` + `reset --hard` → ask (Bash and PowerShell)
  - 11 or 12 options, then `-C` + 70-piece value + `reset --hard` → ask; 12 x (`-C` + 70-piece value) + `reset --hard` → ask
  - `-C` + 62 / 64 / 66-piece value + `reset --hard` → ask / ask / ask; `--git-dir=` + 62 / 64 / 66 pieces + `push -f` → ask / ask / ask
  - 70-piece values built from `$(a b)`, `` `a b` ``, `'a'b`, `a\ ` → ask
  - `git status && git` + 13 x `-C .` + `reset --hard` → ask; same in `( ... )` → ask
  - Under the caps, harmless: `-C . log` + 12 dashed args, 12 x `-c a=b` + `log`, `-C . commit -m` + 10 KB message, PowerShell `-C C:\Users\...\19 status`, `git log --format=` + 70 pieces → all allow
- Timing probe (scratchpad r3/one.js, r3/multi.js; `spawnSync` with a timeout):
  - `'git -C ' + '`'.repeat(n) + ' status'`: n=22 → 116 ms, n=26 → 291 ms, n=40 → **killed after 120 000 ms** (same for `... reset --hard`, 57 characters)
  - Same input on the round 2 guard (`git show ad50f99:hooks/guard.js`): n=26 → 184 ms, n=30 → 756 ms (the growth started in round 2)
  - `('git -C ' + 'a`\\'.repeat(30) + ' status\n').repeat(5) + 'git reset --hard'` (541 characters) → ask after **7 578 ms**; `.repeat(20)` words x 10 lines (766 characters) → 4 383 ms
  - cloud/settings.json:22 gives the guard hook `"timeout": 15`
- Candidate fix probe (scratchpad r3/fixcheck.js, regexes only, not the guard): with the backtick piece below, 40 and 5000 backticks + `reset --hard` → match in 0 ms. The 541-character case → match in 0 ms. `` git -C `pwd` push --force ``, PowerShell `-C "C:\r\" reset --hard` and `-C C:\my` dir reset --hard` → match. `git -C ../repo status` → no match.

## Spec
- AC1 force push after `-C` (`--force`, `-f`), same reason → met (guard.js:37, sameAsk tests in guard.test.js)
- AC2 `-C ../repo reset --hard [HEAD~1]` → met
- AC3 `-c k=v` → met
- AC4 `--git-dir=` / `--git-dir <p>` → met
- AC5 `--work-tree=` / `--work-tree <p>` → met
- AC6 `--no-pager` → met
- AC7 several options with a quoted path, `-C status reset --hard`, chained command → met
- AC8 force-with-lease unprompted with and without options → met
- AC9 push main, clean -fd, branch -D, checkout . after `-C` → met (branch -D rule still case-sensitive, guard.js:42)
- AC10 harmless commands with options stay unprompted → met
- Round 2 Important (caps fail open) → met. guard.js:21-24 `gitTooComplex` asks when a 13th option follows 12 groups or a word before the subcommand has 64 pieces. Every cap probe above asks. Tests at guard.test.js:273-283.
- Design Constraints ("The rules run on whole call texts of up to 500 KB within 2 s ... Any new regex fragment must have one parse per token, with no nested ambiguous quantifiers") and the design's "no two piece types may start with the same character" → wrong. See Findings.
- No reason texts of existing rules changed; deny rules untouched → met

## Findings
- [Important] hooks/guard.js:15-16 `gitPiece` gives a backtick two readings: it can open a substitution (`` \x60[^\x60]*\x60 ``, which also spans spaces and newlines) or be a one-character escape piece (`[\\\x60][\s"']?`). Inside `gitWord` = `(?:gitPiece){1,64}`, a run of backticks after a git option can therefore be split in exponentially many ways. Each rule that ends up failing (both `gitTooComplex` entries and all six prefix rules) tries every split. Measured: `git -C ` + 40 backticks + ` status` or ` reset --hard` (57 characters) does not return within 120 s, and five `git -C a\`\…` lines (541 characters) take 7.6 s. This breaks the design's timing constraint (500 KB in 2 s, one parse per token) and the round 2 claim "linear timing unchanged". It also fails open. The guard hook has a 15 s timeout (cloud/settings.json:22), and when the hook is killed, Claude Code most likely lets the tool call run, so a `git reset --hard` in that call gets no prompt. That last step is inference: the harness's timeout behavior was not checked here. The growth started in round 2 (ad50f99); round 3 adds two more regexes that try every split.
  → Give each backtick one reading. Split the shared alternative `[\\\x60][\s"']?` in two: `\\[\s"']?` for the backslash, and `\x60(?![^\x60]*\x60)[\s"']?` for the backtick. The backtick then reads as a one-character piece only when no closing backtick follows, and as a substitution otherwise. Probed in scratchpad r3/fixcheck.js: every probe in the last Checks bullet runs in about 0 ms with the expected match. Don't use a lookahead-plus-backreference atomic group (`(?=(...))\1`): `gitPiece` is pasted into one regex several times, so a fixed `\1` would point at the wrong group. Then run the round 2 backtick tests and add timing tests in the existing `timed` style: `'git -C ' + '`'.repeat(KB500 / 2) + ' reset --hard'` and `('git -C ' + 'a`\\'.repeat(30) + ' status\n').repeat(N) + 'git reset --hard'`, both answering ask within the 2 s budget. (confidence 85)

## Minor
- hooks/guard.js:36 `gitTooComplex` comes first in the `ask` table, so it takes the reason even when a specific rule also matches. `git` + 12 x `--no-pager` + ` reset --hard` (the specific rule matches) now shows "git command too complex ..." instead of "git reset --hard discards uncommitted work". This is because the 12th `--no-pager` can take `reset` as its value and `--hard` then counts as the 13th option. Moving the two entries to the end of the table keeps the specific reason whenever a specific rule matches, in line with the plan's "same decision and reason".
- hooks/guard.js:22 (new false-positive class, accepted by the plan's "unneeded prompt is fine") A valueless option lets the subcommand be read as its value. So the fallbacks also fire on harmless commands such as `git --no-pager log` followed by 12 dashed args, or `git --no-pager log --format=` + 64 pieces. `\bgit` without a command-start anchor also makes `ls foo.git` + 13 flags ask.
- work/19/implement.md:18 The stale sentence "Trade-off: ... is not seen" is still there; line 23 now says it is superseded. Deleting it would be clearer.

## Out of scope
- hooks/guard.js (pre-existing) `push\b.*` rules are quadratic over many `git push` starts (`'git push x '.repeat(25000)` takes 29 s on BASE).
- hooks/guard.js (pre-existing) A line continuation hides the subcommand: `git \<newline> push --force origin feature` gets no prompt on BASE or here.
- hooks/guard.js (pre-existing) `git.exe ...` is not matched by `\bgit\s+`.
- hooks/guard.js `isTextCommand` (pre-existing, listed in design.md) only masks `git commit` when `commit` is word 2.
