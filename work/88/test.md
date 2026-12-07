# Test #88
STATUS: pass
## Trace
| Criterion | Test (file:name) | Coverage | Action |
|---|---|---|---|
| AC1 block comments, escaped quotes | guard.test.js #88 asks88 rows (PS block comments, Bash/PS escaped quotes) | covered | none |
| AC2 partly quoted options, all git rules | #88 ask rows per tool (clean, reset, branch, checkout, switch, restore, push) | covered | none |
| AC3 Bash `$'..'`, backslash, PS backtick in options | #88 Bash/PS escape rows | covered | none |
| AC4 quoted subcommand names, stash, checkout . | #88 ask rows | covered | none |
| AC5 escaped separators | #88 AC5 rows | covered | none |
| AC6 push reads only its own arguments | #88 AC6 allow/ask rows, continuation rows | covered | none |
| AC7 safe quoted options stay allowed; existing suite | #88 AC7 allow rows; full suite green | covered | none |
| AC8 known limit rows | #88 knownLimit88 rows | covered | none |
| AC9 500 KB timing | #88 timedRun rows (5 shapes, both tools where stated) | covered | none |
| AC10 BASE-vs-HEAD fuzz | work/88/fuzz.js (not a suite test) | n/a | not run by me |
## Gaps
- [5] No everyday-git allow rows in the #88 block (push feature then `; tail -f log`, commit messages quoting -f/--hard, escaped file names) → regression where the new reading turns everyday commands into asks (added)
## Added tests
- guard.test.js "#88 ... allow" everyday rows (both tools): `git push origin feature; tail -f log`, `git push -u ...; tail -f log`, `git commit -m` with quoted -f/--hard/--force text, `git checkout -b "x"`, `git checkout "feature"`, `git diff "a b.txt"`, plus Bash `git checkout fea\ture`, `git add my\ file.txt`, `git add a\&b.txt` and PowerShell backtick equivalents → turn red if quote/escape handling makes any of these ask.
## Failing tests (not committed)
- none. (My first drafts `git checkout feature -- <file>` asked; that is the existing, intended "local changes" rule, so I replaced those rows.)
## Checks
- node --test hooks/guard.test.js → 1664 tests, 1664 pass, 0 fail
## Out of scope
- `git checkout <branch> -- <file>` asks "local changes" by design, so an everyday allow row for it is not possible.
