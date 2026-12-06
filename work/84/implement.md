# Implement #84
## Summary
The guard's git rules now ask on `git checkout` with `-f`/`--force` after path words, on `--pathspec-from-file`, and on whole-word quoted `-f`/`--force` (checkout and switch). `checkout -B` / `switch -C` get no rule (decision recorded in a code comment).

## Behaviors
- checkout force after paths (AC1) → `#84 <tool> ask: git checkout main a.js -f` etc. (red → green)
- checkout --pathspec-from-file (AC2) → `#84 <tool> ask: git checkout --pathspec-from-file=...` (red → green)
- checkout quoted force before/after paths (AC3) → `#84 <tool> ask: git checkout "-f" main` etc. (red → green)
- switch quoted force (AC4) → `#84 <tool> ask: git switch "-f" main` etc. (red → green)
- -C / -B stay quiet (AC5), everyday checkout/switch stay quiet (AC6) → `table('allow', ...)` rows (green from the start)
- linear on 500 KB input (AC7) → `git scan timing <tool> 84 ...` rows (red → green where an ask is expected)
All rows run on Bash and PowerShell, in the `#84` block at the end of hooks/guard.test.js.

## Verification
`node --test hooks/` → 1032 pass, 0 fail, duration 95430 ms (all timing rows under 2 s each).

## Deviations
none (`lastCleanForceIn` generalised to `lastTokenIn`, clean behavior unchanged).

## Knowledge candidates
- Later-force lookup: once a git reader has passed a path word, it asks if a force token appears anywhere later in the text, found by one cached right-to-left pass (seen: hooks/guard.js lastTokenIn, cleanForces, checkoutDiscards).

## Out of scope
- `git checkout <commit> <path>` without `--` and without a force flag still gives no decision (hooks/guard.js checkoutDiscards).
- Quoted option words in other git rules (`git clean "-f"`, `git reset "--hard"`, restore, stash, switch `--discard-changes`).
- Posting the -C/-B no-rule decision on issue #84 is the SM's step: no rule, the reflog keeps the old tip and the working tree is untouched; a force flag still asks.

## Review round 2
- [Important] everyday checkouts asked when other commands/redirections with f-flags followed → fixed: a second word counts only if it is on the same line, not a `#` comment, not a redirection fd, and not the value of `-b`/`-B`/`--orphan`; the later-force lookup stops at the end of checkout's own arguments (unquoted newline, `;`, `&`, `|`, `<`, `>`, `#`; an unterminated quote hides separators, fails closed). Option words across a newline are still read (`git checkout main` + LF + `-f` asks). Allow rows for the review's 7 commands plus `;`/`&&` after paths, ask rows for `git checkout a b -f`, `a.js "x;y" -f`, `-f 2>&1`, `-b feat origin/main a.js -f`, both tools. Index is two linear passes, cached per scan.
- [Minor] quoted-alternative regex merged → fixed.
Verification (round 2): `node --test hooks/` → 1060 pass, 0 fail, 1 skipped.
