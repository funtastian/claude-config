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
node --test hooks/ → 258 pass, 0 fail, 1 skipped (pre-existing)
## Deviations
none (plugin version not bumped, per ANSWERS)
## Out of scope
- See work/19/design.md Out of scope; no new findings.
## Review round 2
- [Important] backslash / backtick / `$( )` hid the subcommand → fixed. `gitWord` now reads `\` and backtick as escape and as plain character, closes a double-quoted run also at `\"` before whitespace/end (PowerShell paths), and accepts `$( ... )` and backtick substitutions. Tests: 4 PowerShell and 3 Bash ask rows (red on round 1 guard, green now), plus a 500 KB timing test.
- [Minor] quadratic scan over many `git` starts → fixed: option groups capped at 12 (`{0,12}`), word pieces at 64, plain runs matched maximally only. 140 KB `git -a ` x20000 now ~170 ms (round 1: >90 s); `git -a ` x40000 + `git reset --hard` answers ask in ~190 ms. Trade-off: more than 12 global options (or a word of more than 64 quoted/escaped pieces) in front of the subcommand is not seen.
- [Minor] `--no-pager log -- push.sh main` extra prompts → not changed (accepted by plan: unneeded prompt is fine).
