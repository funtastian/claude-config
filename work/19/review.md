# Review #19
VERDICT: approve
Round 6. The round 5 review is c6d7fea and the fix under review is 1dc4e28. This file replaces the round 5 review. Items already filed as #65 are not repeated here.

## Checks
- `node --test hooks/` → 301 tests: 300 pass, 0 fail, 1 skipped (the statusline PC script is absent; pre-existing).
- `node --check hooks/guard.js` → ok
- lint / build → this repo has none configured.
- `git status --short` → clean worktree.
- Red/green check of the new test rows. I ran each guard through `spawnSync` (scratchpad r6/near.js). The round 5 guard came from `git show 813fef5:hooks/guard.js`.
  - These three rows return allow on 813fef5 and ask on 1dc4e28:
    - PowerShell: `git -C $(Join-Path (Get-Location) repo) reset --hard`
    - PowerShell: `git -C a(b c) reset --hard`
    - Bash: `git -C $(cd $(dirname $0) && pwd) reset --hard`
  - The allow row `git -C $(Join-Path (Get-Location) repo) status` (PowerShell) returns allow on both commits.
  - The round 5 probe `... push --force origin x` (PowerShell) changes from allow to ask.
- Nesting probes (r6/near.js), all ask on 1dc4e28:
  - Nested substitutions and groups: `$(a $(b $(c)))`, `$(a (b (c)))`, `((a)(b))`, `a$(b)c(d)`, `a$(b $(c))d`, `$((1+2))`.
  - `$( (cd x; pwd) )`. It was allow on 813fef5.
  - `@(a, b)` in PowerShell. It was allow on 813fef5.
- Unbalanced probes:
  - `$(a (b) reset --hard` (both dialects) and `a(b reset --hard` (PowerShell) → ask with "too complex".
  - `a)`, `)` and `$(a))` → ask.
- Probes with substitutions inside quotes:
  - `"$(cd "$(dirname "$0")" && pwd)"`, `"$(a ")")"`, `"$(Join-Path (Get-Location) repo)"` and `"$((Get-Location).Path)"` → ask.
  - `$(echo ')')`, `$(echo ")")` and `$('a)b' + (x))` → ask. Round 5 returned "too complex" for these; this round returns the real reason.
  - Escaped quotes inside a group return "too complex", so they fail closed.
- Over-ask probes, all allow on both commits:
  - `git -C $(git rev-parse --show-toplevel) status`
  - `git -C (Get-Location) log --format="(%h)"`
  - `git commit -m "fix (x)"`
  - `git -C x commit -m "(note" && echo done`
  - `git -c core.pager=less(1) status`
- Timing probes on 1dc4e28 (r4/timing.js, r5/ps5.js, and r6/time6.js, about 500 KB per input):
  - Every word-scan row answers in 66 to 154 ms. Examples:
    - 256 K `$(` → ask in 74 ms.
    - `$(`×128 K + `)`×128 K → ask in 86 ms in Bash and 68 ms in PowerShell.
    - `a(`×256 K (PowerShell) → ask in 69 ms.
    - `$(` + 500 K of `"a" ` → ask in 77 ms.
    - `git -C $(a) `×43 K → ask in 109 ms.
  - The three push-repetition rows are still killed at 10 s. That cost comes from the pre-existing push rules and is filed in #65 item 1, the same as in round 5.

## Spec
- AC1 to AC10 → met. They are unchanged since round 5, and the full suite passes.
- Round 5 Important, part 1 (`$(` ended at the first `)`) → met. guard.js:59-73: the `$(` branch and the PowerShell `(` branch now share one depth-counting scan, in both dialects. Tests are at guard.test.js:315-320, and the probes above confirm it.
- Round 5 Important, part 2 (a mid-word `(` did not end a PowerShell plain run) → met at guard.js:84, test at guard.test.js:317.
- Round 5 Minor (implement.md "first three") → met. implement.md:29 now says "first two" and explains why.
- Plan Expected ("global options do not change the decision") and Assumption ("when unclear, ask") → met for every nesting, unbalanced and quoted form probed, except the rare escape forms listed under Minor.
- Reason texts of the existing rules are unchanged, the deny rules are untouched, and the diff adds nothing unrequested → met.

## Findings
- none

## Minor
- hooks/guard.js:63-72. The opaque group scan ignores escapes. It counts a Bash `\(` or a PowerShell `` `( `` as nesting, and it skips a quoted string up to the next quote even when that quote is escaped. With a stray `)` or `'` later on the line, the scan reads past the real end of the substitution, so the real subcommand stays hidden. Each of these returns **allow**:
  - `git -C $(echo \() reset --hard #)` (Bash; 813fef5 returned ask)
  - `git -C (echo `() reset --hard #)` (PowerShell)
  - `git -C $(echo "\")'" ) reset --hard #'` (Bash)

  BASE also allows all of them. Without the stray closing character, these forms fail closed with "too complex". They are rare (confidence about 50), so this does not block. Suggest adding them to #65: honor the dialect's escape character inside the group, as the outer `"` branch already does.

## Out of scope
- none new. The earlier items are in #65.
