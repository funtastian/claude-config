# Implement #76
## Summary
Closed the remaining git gaps in the guard: quote-idiom view, force flag / `.` followed by `)` or `"`, `git clean` long/later force flag, new ask rules for `git checkout -- <path>` and `git restore <path>`. Folded the #65 test helpers into `sameAsk`/`timedRun`.

## Behaviors
- `'"'"'` idiom inside bash -c no longer hides reset --hard → #76 block row (red → green)
- `--force)` / `--force"` ask, `--force-with-lease)`/`"` allow → sameAsk/table rows, both tools
- `git clean --force`, `-d --force`, `-d -f` ask with the `git clean -f` reason; `-n` allow
- `cmd /c "git checkout ."` / `"git restore -- ."` ask with the existing reason
- `git checkout -- p`, `git checkout HEAD -- p` ask (`Discarding local changes to files`); `checkout main/-b x/x` allow
- `git restore p`, `-- p`, `--source=.. p`, `--staged --worktree p` ask; `--staged p`, `-S p` allow
- Timing rows: `git restore x `/`git checkout -- x ` repeated ask < 2 s; `git restore --staged x ` repeated allow
- Soft/mixed reset: allow rows locked, no rule (decision: nothing is lost, changes stay in the working tree)
All were written as one block of rows first (31 red), then implemented together (green).

## Verification
node --test hooks/guard.test.js → 682 pass, 0 fail

## Deviations
Test rows were added in one batch and the guard changes in one commit instead of one commit per row. Shared `timedRun` timeout raised 10000 to 20000 (the #65 helper's value).
Round 2: `git restore --staged x ` repeated now asks (was allow in round 1): the reader now reads past path words for later options, every word counts toward the cap, and hitting the cap fails closed. Letting path words or repeated flags go uncounted made the scan quadratic (20 s), so the cap stays on all words.

## Review round 2
- [Critical] nextWord ASCII-only whitespace → fixed: `nextWord` uses `/\s/`; rows for NBSP, em space, ideographic space, U+FEFF (`\u` escapes) on both tools, `sameAsk` against `git clean -f`.
- [Minor] restore options after the path → fixed: `--worktree`/`-W` after a path asks; `--staged a.js`, `a.js --staged` still allow; rows on both tools.

## Review round 3
- Critical (later words set staged) -> fixed: after a path word only worktree can be set; restore arguments end at newline, `#` (also `;`, `&&`, `|` via nextWord). Rows added on both tools; `git restore a.js --staged` now asks.
- Minor split line -> fixed. Minor u-escapes in Unicode rows -> fixed. Minor `-sStaging` -> fixed: short group stops at `s`.
- Verification: node --test hooks/guard.test.js -> 702 pass, 0 fail (65 s, timing rows included).

## Knowledge candidates
- Git view: one text the git scan reads in turn (original, joined, quote-idiom); a later view only adds asks (seen: guard.js gitAsk)
- Argument check: keyword matched at a word position, then a bounded word reader decides (seen: guard.js gitRules)

## Out of scope
- `git checkout -f/--force`, `git switch --discard-changes/-f`, `git stash drop/clear` get no decision (see plan.md Findings).
- Force flag / `.` followed by other characters (`'`, `;`) still no decision.
