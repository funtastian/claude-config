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
node --test hooks/ → 245 pass, 0 fail (includes #18 timing tests)
## Deviations
none (plugin version not bumped, per ANSWERS)
## Out of scope
- See work/19/design.md Out of scope; no new findings.
