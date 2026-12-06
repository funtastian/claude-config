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
node --test hooks/ → 272 pass, 0 fail, 1 skipped (pre-existing)
## Deviations
none (plugin version not bumped, per ANSWERS)
## Out of scope
- See work/19/design.md Out of scope; no new findings.
## Review round 2
- [Important] backslash / backtick / `$( )` hid the subcommand → fixed. `gitWord` now reads `\` and backtick as escape and as plain character, closes a double-quoted run also at `\"` before whitespace/end (PowerShell paths), and accepts `$( ... )` and backtick substitutions. Tests: 4 PowerShell and 3 Bash ask rows (red on round 1 guard, green now), plus a 500 KB timing test.
- [Minor] quadratic scan over many `git` starts → fixed: option groups capped at 12 (`{0,12}`), word pieces at 64, plain runs matched maximally only. 140 KB `git -a ` x20000 now ~170 ms (round 1: >90 s); `git -a ` x40000 + `git reset --hard` answers ask in ~190 ms. Trade-off: more than 12 global options (or a word of more than 64 quoted/escaped pieces) in front of the subcommand is not seen.
- [Minor] `--no-pager log -- push.sh main` extra prompts → not changed (accepted by plan: unneeded prompt is fine).
## Review round 3
- [Important] caps failed open → fixed. Two extra ask rules (`gitTooComplex`, reason "git command too complex to check ...") fire when 12 option groups are followed by a 13th option, or when a word before the subcommand has 64 pieces. Caps and linear timing unchanged. Tests: 13 x `--no-pager`/`-C a`/`-c k=v`/20 x `-C .` before push --force, reset --hard, branch -D, push main; PowerShell 13 x `-C .`; 66-piece `"a"b` values; 140-piece `a\ ` value (all ask). Harmless commands under the caps (12 options + log, 5 x `-C a` + status, 40-piece value + log) stay allow. The 500 KB timing test (d) now expects ask (it has far more than 12 options).
- Trade-off updated: a command with 13+ global options asks even if harmless (accepted by plan).
- [Minor] stale trade-off sentence above ("is not seen") superseded by this fallback.
