# Implement #78
## Summary
The git rules in hooks/guard.js now treat Unicode spaces as word breaks, and ask on `git checkout -f`, `git switch --discard-changes`/`-f`/`--force`, `git stash drop`/`clear`, `git clean <path> -f`, abbreviated `--worktree` and `--pathspec-from-file` on restore. The stdin reader decodes UTF-8 across chunks, and Bash backslash-newline in restore arguments is read as a continuation.

## Behaviors
- Multi-byte char split across stdin chunks keeps its meaning (setEncoding utf8) → sameAsk `git clean` + 100000 NBSP + `-f`, 3-byte timed row (red → green)
- Unicode spaces split words in gitWordEnd / walk / wordScan (new `isGitSpace`) → `git -C x`/`--no-pager` + S + `reset --hard` rows, timed rows (red → green)
- `git checkout -f/--force` asks (also after one commit-ish) → `#78 ... ask` checkout rows (red → green)
- New `git switch` rule (`switchDiscards`) → switch rows (red → green)
- New `git stash drop|clear` rule → stash rows, 500 KB spaces timed row (red → green)
- `git clean` force flag after a path (right-to-left `lastCleanForce` table in the gitScan ctx, linear) → clean rows + timed rows (red → green)
- `--worktree` abbreviations (`--w` and up) → restore rows (red → green)
- `--pathspec-from-file[=...]` names paths → restore rows (red → green)
- Bash backslash-newline continuation in restore/switch args (AC10) → CONT rows (red → green)

## Verification
node --test hooks/guard.test.js → 931 tests, 931 pass, 0 fail, duration 85.7 s; all new timing rows under 400 ms each (limit 2 s). No lint or build in the repo.

## Deviations
- One commit for everything (tests and code were written together in one block), not one per task.
- `forceWord`/`longAbbrev` helpers are shared by checkout, switch and restore instead of per-reader copies.

## Knowledge candidates
- Git word space: in the git rules any JS `\s` char separates words (`isGitSpace`), because PowerShell splits at Unicode spaces (seen: hooks/guard.js)
- Reader cap: git argument readers read at most 12 words and fail closed beyond (seen: guard.js MAX_GIT_OPTIONS)
- ctx (gitScan): per-text object passed to readers with `ps` and the lazy `lastCleanForce` (seen: guard.js gitScan)

## Out of scope
- `git checkout --pathspec-from-file`, `git switch -C`/`git checkout -B` get no decision (plan Findings).
- `git checkout <a> <b> -f` stays without a decision (the commits > 1 early return keeps `rep('git checkout x ')` allow).
- Text such as `git clean src && <delete> -f` may false-ask: a force token anywhere later in the text asks (accepted fail closed).
- PowerShell backtick-newline in restore arguments still false-asks.
