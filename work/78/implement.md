# Implement #78
## Summary
The git rules in hooks/guard.js now scan an extra PowerShell space view (word-break chars to ' ', U+0085 in, U+FEFF out) after the original text, and ask on `git checkout -f`, `git switch --discard-changes`/`-f`/`--force`, `git stash drop`/`clear`, `git clean <path> -f`, abbreviated `--worktree` and `--pathspec-from-file` on restore. The stdin reader decodes UTF-8 across chunks, and Bash backslash-newline in restore arguments is read as a continuation.

## Behaviors
- Multi-byte char split across stdin chunks keeps its meaning (setEncoding utf8) → sameAsk `git clean` + 100000 NBSP + `-f`, 3-byte timed row (red → green)
- PowerShell space view as extra scan in gitAsk (union, never loses a BASE ask) → `git -C x`/`--no-pager` + S + `reset --hard` rows, U+0085 rows, Unicode-space-in-value rows (red → green)
- `git checkout -f/--force` asks (also after one commit-ish) → `#78 ... ask` checkout rows (red → green)
- New `git switch` rule (`switchDiscards`) → switch rows (red → green)
- New `git stash drop|clear` rule → stash rows, 500 KB spaces timed row (red → green)
- `git clean` force flag after a path (right-to-left `lastCleanForce` table in the gitScan ctx, linear) → clean rows + timed rows (red → green)
- `--worktree` abbreviations (`--w` and up) → restore rows (red → green)
- `--pathspec-from-file[=...]` names paths → restore rows (red → green)
- Bash backslash-newline continuation in restore/switch args (AC10) → CONT rows (red → green)

## Verification
node --test hooks/guard.test.js → 946 tests, 946 pass, 0 fail, duration 87 s; all new timing rows under 400 ms each (limit 2 s). No lint or build in the repo.

## Deviations
- One commit for everything (tests and code were written together in one block), not one per task.
- Row `78 ideographic-space git -C x status repeated` now expects ask (too complex) like BASE: the original text is one giant ASCII word. Removed U+FEFF from the break rows (not a PowerShell break).
- `forceWord`/`longAbbrev` helpers are shared by checkout, switch and restore instead of per-reader copies.

## Review round 2
- Critical (Unicode space in option value hides subcommand) → fixed: isGitSpace removed, ASCII split kept; PS space view added as extra scan; 7 rows x 2 tools
- Important (U+0085) → fixed: U+0085 in the view; 5 rows on PowerShell. Rule regexes/nextWord keep `\s` (BASE); the view covers U+0085
- Minor CRLF continuation in restoreWord → fixed (dropped); comment :160 → fixed (removed with isGitSpace, new comment on PS_BREAKS); forceWord fixed regexes → fixed
- `git clean -n src; tail -f` false ask → accepted

## Knowledge candidates
- PS space view: same-length copy of the text with PowerShell word-break chars (not U+FEFF) as spaces, scanned as an extra view (seen: hooks/guard.js gitAsk)
- Reader cap: git argument readers read at most 12 words and fail closed beyond (seen: guard.js MAX_GIT_OPTIONS)
- ctx (gitScan): per-text object passed to readers with `ps` and the lazy `lastCleanForce` (seen: guard.js gitScan)

## Out of scope
- `git checkout --pathspec-from-file`, `git switch -C`/`git checkout -B` get no decision (plan Findings).
- `git checkout <a> <b> -f` stays without a decision (the commits > 1 early return keeps `rep('git checkout x ')` allow).
- Text such as `git clean src && <delete> -f` may false-ask: a force token anywhere later in the text asks (accepted fail closed).
- PowerShell backtick-newline in restore arguments still false-asks.
