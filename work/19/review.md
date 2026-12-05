# Review #19
VERDICT: changes-requested
## Checks
- `node --test hooks/` → 251 tests, 250 pass, 0 fail, 1 skip (statusline PC script absent, pre-existing)
- lint / build → none configured in this repo
- Regression check against BASE: `git show 74b3b9e:hooks/guard.js` fed `git -C ../repo push --force origin feature`, `git -C ../repo reset --hard`, `git -c user.name=x reset --hard`, `git -C ../repo checkout .` → no output (no prompt) for all four. The new tests therefore fail without the fix.
- Ad-hoc probe (scratchpad script, Bash and PowerShell payloads) → results quoted under Findings and Minor.

## Spec
- AC1 force push after `-C` (`--force`, `-f`), same reason → met (hooks/guard.js:27, sameAsk tests in hooks/guard.test.js)
- AC2 `-C ../repo reset --hard [HEAD~1]` same reason → met (guard.js:29, sameAsk)
- AC3 `-c k=v` with push --force / reset --hard → met (sameAsk)
- AC4 `--git-dir=` / `--git-dir <p>` → met (table ask)
- AC5 `--work-tree=` / `--work-tree <p>` → met (table ask)
- AC6 `--no-pager` → met (table ask)
- AC7 multi-option with quoted path, `-C status reset --hard`, chained → met (table ask)
- AC8 force-with-lease stays unprompted with and without options → met (test "force-with-lease gets the same no-prompt decision...")
- AC9 push main, clean -fd, branch -D, checkout . after `-C` → met (sameAsk; branch -D rule still case-sensitive, guard.js:32)
- AC10 harmless commands with options stay unprompted → met (table allow)
- Plan Expected / design constraint "when in doubt ask; if the words in front of a subcommand can be read in more than one way, a rule must fire if any reading puts the dangerous subcommand there" → wrong for backslash, backtick and unquoted `$( )` in option values (see Findings)
- Scope "commands that do not prompt today without global options still do not prompt with them" → partly (a few contrived extra prompts, see Minor; the plan accepts unneeded prompts)
- No reason texts changed, deny rules untouched, no scope creep → met
- Safety of the change: with zero options `gitPrefix` reduces to `\bgit\s+`, so every command the old rules caught is still caught (strict superset).

## Findings
- [Important] hooks/guard.js:13 `gitWord` commits to one reading of `\`, backtick and `$(`: a backslash or backtick always escapes the next character (even whitespace or `"`), and an unquoted `$( ... )` containing spaces is split into words. Global options can therefore still hide the subcommand. Probe results (all `allow`, i.e. no prompt):
  - PowerShell: `git -C "C:\repo\" reset --hard`, `git -C "C:\repo\" push --force origin feature`, `git -C C:\repo\ push --force origin feature`, `git -C .\repo\ reset --hard` (trailing-backslash Windows paths; in PowerShell `\` is not an escape, so these really run)
  - Bash: `git -C $(git rev-parse --show-toplevel) push --force origin feature`, `git -C $(dirname "$f") reset --hard`, ``git -C `pwd` push --force origin feature``
  This contradicts the plan's Expected ("a dangerous command that gets through without one is not [acceptable]") and design.md Constraints ("a rule must fire if any of those readings puts the dangerous subcommand there"). PowerShell is the primary shell on this machine, so the trailing-backslash case is realistic.
  → Fail closed on these characters: let a word also end at a lone `\` or backtick (treat them as plain characters as well as escapes), let a double-quoted run also close at a `"` preceded by a backslash (PowerShell reading), and add word pieces for unquoted `\$\([^)]*\)` and `` `[^`]*` `` substitutions. Keep it linear (one extra choice per escape character). Add `ask` tests for the seven commands above (PowerShell ones with `tool_name: 'PowerShell'`). (confidence 85)

## Minor
- hooks/guard.js:14 The unbounded `(...)*` loop makes the ask scan quadratic over many `git` starts: `'git -a '.repeat(20000) + 'x'` (140 KB) runs >90 s on the new hook vs 171 ms on BASE, and `'git -a '.repeat(40000) + 'git reset --hard'` times out instead of answering `ask` (BASE: ask in 188 ms). A hook timeout lets the command run. Only crafted input triggers it, and a similar pre-existing quadratic shape exists (see Out of scope). A bound such as `{0,16}` on the option-group loop would cap each attempt; not verified here. design.md already lists the missing long-option timing test as a follow-up.
- hooks/guard.js:14 A valueless option lets the real subcommand be read as its value, so later arguments can be taken as the subcommand: `git --no-pager log -- push.sh main`, `git --no-pager commit -m push-main-fix`, `git --no-pager log --grep reset --hard` now ask, while the same commands without `--no-pager` do not. Contrived and within the plan's "an unneeded prompt is acceptable" stance.

## Out of scope
- hooks/guard.js:27-28 (pre-existing) `push\b.*` rules are quadratic over many `git push` starts: `'git push x '.repeat(25000)` (275 KB) takes 29 s on BASE, past the 2 s / 500 KB budget from #18.
- hooks/guard.js:14 (pre-existing class) Line continuations hide the subcommand with or without options: `git \<newline>  push --force origin feature` gets no prompt on BASE and here.
- hooks/guard.js:14 (pre-existing) `git.exe ...` is not matched by `\bgit\s+` (Windows explicit executable name).
