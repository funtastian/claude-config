# Review #19
VERDICT: changes-requested
Round 5. The round 4 review was aa7b31d^ (fb22292), and the fix under review is 813fef5. This file replaces the round 4 review. The round 4 Minors at guard.js:84, :99 and :96, and the Out of scope items, are filed as #65 and are not repeated here.

## Checks
- `node --test hooks/` → 297 tests, 296 pass, 0 fail, 1 skip (statusline PC script absent, pre-existing)
- `node --check hooks/guard.js` → ok
- lint / build → none configured in this repo
- `git status --short` → clean worktree
- Red/green check of the new test rows. Each guard ran through `spawnSync` (scratchpad r5/t.js, round 4 guard taken from `git show 8d5ccec:hooks/guard.js`):
  - On the round 4 guard: `(git rev-parse --show-toplevel) push --force`, `(Join-Path $HOME repo) reset --hard` and the unclosed `(Join-Path $HOME repo reset --hard` → allow. On 813fef5 → ask.
  - `((Get-Location).Path) reset --hard` was already ask on the round 4 guard, so it was not red (see Minor).
  - The allow rows (`(Get-Location) status`, nested `.Path` status) stay allow.
- Round 4 timing probes, re-run (r4/timing.js, 813fef5 vs BASE): every row matches round 4 within noise. Examples: 256 K PowerShell backticks → ask 80 ms; `$(a ` x 128 K → ask 66 ms; `"a\" ` x 43 K → ask 158 ms; `git -C x push` + spaces → 683 ms. The `push` repetition rows are still killed at 10 s. That cost comes from the pre-existing `push\b.*` rules and is filed in #65.
- New grouping timing probes (r5/ps5.js, PowerShell, about 500 KB each). Results:
  - 512 K `(` → ask (too complex) 75 ms.
  - 256 K `(` + 256 K `)` → ask 70 ms.
  - `("a" ` x 100 K → ask 74 ms.
  - `git -C (` + 5 000 spaces, x 100 → ask 72 ms.
  - `git -C (a) ` x 46 K + `reset --hard` → ask 114 ms.
  - `git -C (` x 64 K + `reset --hard` → ask 69 ms.
  - The depth scan is linear and stays within the budget.
- Grouping and nesting probes (r5/ps5.js), 813fef5 vs BASE:
  - `git -C (Get-Item .).FullName reset --hard`, `("a b")`, `('a)b')` → ask. The escaped-quote case `("a`")")` → ask (too complex, fails closed).
  - **allow** for `git -C $(Join-Path (Get-Location) repo) reset --hard` (PS), `git -C $(Join-Path (Get-Location) repo) push --force origin x` (PS), `git -C $(cd $(dirname $0) && pwd) reset --hard` (Bash) and `git -C a(b c) reset --hard` (PS). See Findings.

## Spec
- AC1 to AC10 → met. They are unchanged since round 4, and the full suite passes.
- Round 4 Important (PowerShell `( )` grouping) → met for a group that starts a word (guard.js:63-77), with tests guard.test.js:305-312. Two variants of the same plan requirement are still open; see Findings.
- Round 4 Minor (guard.js:16 comment) → met. guard.js:16-17 now says the word scan is linear and budgeted and the push rules are not.
- Plan Expected ("Global git options between git and the subcommand do not change the guard's decision") and Assumption ("If it is unclear whether a token in front of the subcommand is an option or the subcommand itself, the guard asks") → wrong for a nested group inside `$( )` and a mid-word `(`. See Findings.
- Reason texts of existing rules unchanged; deny rules untouched → met

## Findings
- [Important] hooks/guard.js:59-62 and :87. The round 4 grouping gap remains in two neighbouring forms.
  1. `$(` still ends at the first `)`, with no nesting count. So a group or subexpression inside a subexpression ends the word early, and the rest of the value is read as the subcommand. Each of these returns **allow**:
     - `git -C $(Join-Path (Get-Location) repo) reset --hard` (PowerShell)
     - `git -C $(Join-Path (Get-Location) repo) push --force origin x` (PowerShell)
     - `git -C $(cd $(dirname $0) && pwd) reset --hard` (Bash, the unquoted form of a common idiom)
  2. In PowerShell, the plain-run loop at :87 does not stop at `(`, so `git -C a(b c) reset --hard` → **allow**. implement.md ("A `(` also ends a plain run in PowerShell") says this was done, but the code does not do it.

  Both break the same plan Expected and "when unclear, ask" Assumption as the round 4 finding. Neither is a regression against BASE.
  → In the `$(` branch, use the depth-counting scan that the `(` branch already has: start at the `(` after `$` and count `(` and `)` in one pass, in both dialects. In PowerShell, add `d === '('` to the break condition at :87. Add rows: PowerShell ask `git -C $(Join-Path (Get-Location) repo) reset --hard`, Bash ask `git -C $(cd $(dirname $0) && pwd) reset --hard`, PowerShell ask `git -C a(b c) reset --hard`, and an allow row such as `git -C $(Join-Path (Get-Location) repo) status`. (confidence 80)

## Minor
- work/19/implement.md:29 says "Red before the fix for the first three". The third row (`((Get-Location).Path) reset --hard`) already asks on the round 4 guard (8d5ccec), so only the first two were red.

## Out of scope
- none new. The earlier items are in #65.
