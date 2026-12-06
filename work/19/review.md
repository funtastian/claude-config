# Review #19
VERDICT: changes-requested
Round 2 (round 1 review was a8549a1; this file replaces it).

## Checks
- `node --test hooks/` → 259 tests, 258 pass, 0 fail, 1 skip (statusline PC script absent, pre-existing)
- lint / build → none configured in this repo
- `git status --short` → clean worktree
- Round 1 finding re-probed (scratchpad probe2.js against hooks/guard.js) → `git -C "C:\r\" reset --hard` (PowerShell) ask, `git -C $(a b) push -f origin x` ask; harmless `git -C ../repo status`, `git -C "a b" log --oneline` allow
- Round 1 timing Minor re-probed → `'git -a '.repeat(20000)+'x'` allow in 183 ms; `'git -a '.repeat(40000)+'git reset --hard'` ask in 194 ms; `('git ' + '-C x '.repeat(13)).repeat(5000)` 129 ms
- Cap probe (scratchpad probe.js against hooks/guard.js), Bash unless noted:
  - `git` + 12 x `--no-pager` + ` push --force origin feature` → ask
  - `git` + 13 x `--no-pager` + ` push --force origin feature` → **allow**
  - `git` + 13 x `--no-pager` + ` reset --hard` → **allow**
  - `git` + 13 x `-C a` + ` push --force origin feature` → **allow**
  - `git` + 13 x `-c k=v` + ` reset --hard` → **allow**
  - `git` + 20 x `-C .` + ` reset --hard` → **allow**
  - `git` + 13 x `--no-pager` + ` branch -D old` / ` push origin main` → **allow**
  - PowerShell: `git` + 13 x `-C .` + ` reset --hard` → **allow**
  - `git -C ` + `"a"b` x32 (64 pieces) + ` reset --hard` → ask; x33 (66 pieces) → **allow**
  - `git --git-dir=` + `"a"b` x33 + ` push --force origin feature` → **allow**
  - `git -C ` + `a\ ` x70 + `x reset --hard` → **allow**

## Spec
- AC1 force push after `-C` (`--force`, `-f`), same reason → met (hooks/guard.js:29, sameAsk tests hooks/guard.test.js:245-246)
- AC2 `-C ../repo reset --hard [HEAD~1]` same reason → met (guard.js:31, guard.test.js:247-248)
- AC3 `-c k=v` → met (guard.test.js:250-251)
- AC4 `--git-dir=` / `--git-dir <p>` → met (guard.test.js:253)
- AC5 `--work-tree=` / `--work-tree <p>` → met (guard.test.js:254)
- AC6 `--no-pager` → met (guard.test.js:255)
- AC7 multi-option quoted path, `-C status reset --hard`, chained → met (guard.test.js:249, 256)
- AC8 force-with-lease unprompted with and without options → met (guard.test.js:262-265)
- AC9 push main, clean -fd, branch -D, checkout . after `-C` → met (guard.test.js:258-261; branch -D rule still case-sensitive, guard.js:34)
- AC10 harmless commands with options stay unprompted → met (guard.test.js:266-268)
- Round 1 Important (backslash, backtick, `$( )` hiding the subcommand) → met (guard.js:15 `gitWord`; tests guard.test.js:274-279, timing test :280)
- Plan Expected ("a dangerous command that gets through without one is not [acceptable]") and plan Assumptions ("If it is unclear whether a token in front of the subcommand is an option or the subcommand itself, the guard asks") / design Constraints ("a rule must fire if any of those readings puts the dangerous subcommand there") → wrong at the new caps: past 12 option groups or 64 pieces in one word, the guard fails open (see Findings)
- No reason texts changed, deny rules untouched → met

## Findings
- [Important] hooks/guard.js:15-16 The new caps fail OPEN. `gitPrefix` allows at most 12 option groups (`{0,12}`) and `gitWord` at most 64 pieces (`{1,64}`); when either runs out, the regex simply does not match and the command runs with no prompt. Probe results above: 13 or more global options before `push --force`, `reset --hard`, `branch -D` or `push origin main` → allow (Bash and PowerShell); a 65+-piece option value (`"a"b` x33, `a\ ` x70) → allow. implement.md even states the trade-off ("more than 12 global options ... in front of the subcommand is not seen"), which contradicts the plan's fail-closed stance. The caps themselves are fine for timing; hitting one must ask instead of allow.
  → Add a fail-closed fallback for each cap, plus tests. For the group cap, an ask entry such as `R(String.raw\`\bgit(?:${group}){12}\s+-\`)` (group = the existing `\s+-(?:${gitWord})?(?:\s+(?!-)${gitWord})?`) fires whenever a 13th option follows 12 groups; probed in scratchpad: matches `git` + 13 x `--no-pager` + ` reset --hard`, does not match `git -C ../repo status`, and runs in under 1 ms on `'git -a '.repeat(40000)` and `('git ' + '-C x '.repeat(13)).repeat(5000)`. For the piece cap, do the same at the word level (ask when a prefix word has 64 pieces and the next character is not whitespace), or drop the 64 bound if the timing tests stay green without it. Reason text is the developer's call (a generic "git command with too many global options to check" is fine; asking unnecessarily for 13 harmless options is acceptable under the plan). Add `ask` tests: `git` + 13 x `--no-pager` + ` push --force origin feature`, `git` + 13 x `-C a` + ` reset --hard`, and `git -C ` + `"a"b`.repeat(33) + ` reset --hard`. (confidence 90)

## Minor
- hooks/guard.js:16 (carried from round 1, accepted by plan) A valueless option lets the real subcommand be read as its value, so later arguments can be taken as the subcommand (`git --no-pager log -- push.sh main` asks). Unneeded prompt only.
- work/19/implement.md:18 "Trade-off: ... is not seen" documents a fail-open path as accepted; update it once the fallback lands.

## Out of scope
- hooks/guard.js (pre-existing) `push\b.*` rules are quadratic over many `git push` starts: `'git push x '.repeat(25000)` (275 KB) takes 29 s on BASE, past the 2 s / 500 KB budget from #18.
- hooks/guard.js (pre-existing class) Line continuations hide the subcommand with or without options: `git \<newline>  push --force origin feature` gets no prompt on BASE and here.
- hooks/guard.js (pre-existing) `git.exe ...` is not matched by `\bgit\s+` (Windows explicit executable name).
- hooks/guard.js:67 (pre-existing, listed in design.md) `isTextCommand` only masks `git commit` when `commit` is word 2.
