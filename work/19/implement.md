# Implement #19
## Summary
All six git ask rules in hooks/guard.js now start with a shared `gitPrefix` fragment that skips git global options (`-C`, `-c`, `--git-dir`, `--work-tree`, `--no-pager`, any option-shaped word, quoted values) before the subcommand. An option value may also be read as the subcommand (fail closed). Reasons and deny rules unchanged.
## Behaviors
- force push (`--force`, `-f`) after `-C` → sameAsk tests (red → green)
- reset --hard after `-C`, `-C status`, chained command → sameAsk + table ask (red → green)
- `-c`, `--git-dir`, `--work-tree`, `--no-pager`, combined with quoted path → tests (green on first run, as designed)
- push main, clean -f, branch -D, checkout . with `-C` → sameAsk (red → green)
- force-with-lease and non-risky commands with options stay allow → tests (green on first run)
## Verification
node --test hooks/ → 290 pass, 0 fail, 1 skipped (pre-existing)
## Deviations
none (plugin version not bumped, per ANSWERS)
## Out of scope
- See work/19/design.md Out of scope; no new findings.
## Review round 2
- [Important] backslash / backtick / `$( )` hid the subcommand → fixed. `gitWord` now reads `\` and backtick as escape and as plain character, closes a double-quoted run also at `\"` before whitespace/end (PowerShell paths), and accepts `$( ... )` and backtick substitutions. Tests: 4 PowerShell and 3 Bash ask rows (red on round 1 guard, green now), plus a 500 KB timing test.
- [Minor] quadratic scan over many `git` starts → fixed: option groups capped at 12 (`{0,12}`), word pieces at 64, plain runs matched maximally only. 140 KB `git -a ` x20000 now ~170 ms (round 1: >90 s); `git -a ` x40000 + `git reset --hard` answers ask in ~190 ms. 
- [Minor] `--no-pager log -- push.sh main` extra prompts → not changed (accepted by plan: unneeded prompt is fine).
## Review round 3
- [Important] caps failed open → fixed. Two extra ask rules (`gitTooComplex`, reason "git command too complex to check ...") fire when 12 option groups are followed by a 13th option, or when a word before the subcommand has 64 pieces. Caps and linear timing unchanged. Tests: 13 x `--no-pager`/`-C a`/`-c k=v`/20 x `-C .` before push --force, reset --hard, branch -D, push main; PowerShell 13 x `-C .`; 66-piece `"a"b` values; 140-piece `a\ ` value (all ask). Harmless commands under the caps (12 options + log, 5 x `-C a` + status, 40-piece value + log) stay allow. The 500 KB timing test (d) now expects ask (it has far more than 12 options).
- Trade-off: a command with 13+ global options asks even if harmless (accepted by plan).

## Review round 4 (ANSWERS: replace backtracking prefix)
- [Important] exponential backtracking on backticks (`git -C ` + 40 backticks hung) → fixed. gitPrefix/gitWord/gitPiece regexes and the ask table are gone. `gitAsk` in hooks/guard.js is one left-to-right scan: `git\s+` starts, `gitWordEnd` reads each word (quotes, backslash, backtick, `$( )` as opaque units, dialect aware: Bash backslash / PowerShell backtick escape), skips options and their values, tests the six subcommand rules (sticky regexes) at every possible subcommand word, stops at the first plain word. More than 12 options, an unparseable word (unterminated quote, `$(` without `)`) or a scan budget of 4 x text length + 100 000 characters → ask "too complex". Reasons for the specific rules unchanged; the too-complex fallback is now tried last, so a specific reason wins (review Minor). Tests: 18 timing rows (`-C` + 40/400/4000 backticks, backslashes, double quotes, `$(`, mixed; 140 KB of `git -a `; the 541-character five-line case; 500 KB of backticks), each < 2 s and ask; red on the round 3 guard (7 hung or too slow), green now. The old per-word 64-piece cap is gone (no longer needed).
- [Minor] stale "is not seen" sentence → removed.

## Review round 5
- [Important] PowerShell `( ... )` grouping read as an option value, hiding the subcommand → fixed. In `gitWordEnd`, when `ps` is set, `(` starts an opaque group read to the matching `)` in the same single pass (depth counted, quoted text skipped); no matching `)` returns -1 so the scan asks "too complex". A `(` also ends a plain run in PowerShell. Tests (PowerShell): ask for `git -C (git rev-parse --show-toplevel) push --force ...`, `git -C (Join-Path $HOME repo) reset --hard`, nested `((Get-Location).Path)`, and an unclosed group; allow for `git -C (Get-Location) status` and the nested form. Red before the fix for the first two (the nested `((Get-Location).Path)` row already asked on the round 4 guard), green now.
- [Minor] guard.js:16 comment → fixed: it now says the word scan is linear and budgeted, the push rules are not.
- Other Minors left for a new issue, per ANSWERS.
Verification: node --test hooks/ → 296 pass, 0 fail, 1 skipped (pre-existing).

## Review round 6
- [Important] `$(` ended at the first `)`, and a mid-word `(` did not end a PowerShell plain run -> fixed. In `gitWordEnd` the `$(` branch (both dialects) and the PowerShell `(` branch now share one depth-counting scan (starts at the `(`, quoted text skipped, unmatched -> -1, so the guard asks "too complex"). In PowerShell `(` now breaks the plain run. Still one linear pass; timing rows green. Tests: PowerShell ask `git -C $(Join-Path (Get-Location) repo) reset --hard` and `git -C a(b c) reset --hard`, Bash ask `git -C $(cd $(dirname $0) && pwd) reset --hard` (all three red before, green now); PowerShell allow `git -C $(Join-Path (Get-Location) repo) status` (already allow, guards against over-asking).
- [Minor] implement.md "first three" -> fixed (now "first two").
Verification: node --test hooks/ -> 300 pass, 0 fail, 1 skipped (pre-existing).
