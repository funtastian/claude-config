# Test #86
STATUS: pass
## Trace
| Criterion | Test (file:name) | Coverage | Action |
|---|---|---|---|
| AC1 asks after redirections (checkout/switch/restore/clean) | hooks/guard.test.js `#86 <tool> ask (...)` rows | covered | none |
| AC2 clean args end at newline, `;`, `&&`, `#`, pipe | guard.test.js #86 "clean's arguments end" table | covered | none |
| AC3 clean force flag after path/redirection, `-C`, continuations | guard.test.js #86 asks (untracked), Bash `\` and PS backtick rows | covered | none |
| AC4 redirections stay quiet for checkout/switch/restore | guard.test.js #86 table allow | covered | none |
| AC5 fully quoted clean/reset/branch/checkout forms | guard.test.js #86 quoted asks | covered | none |
| AC6 quoted restore/switch/stash/push forms | guard.test.js #86 quoted asks | covered | none |
| AC7 reset --hard/--merge/--keep anywhere | guard.test.js #86 reset asks | covered | none |
| AC8 quiet forms plus whole suite unchanged | guard.test.js #86 table allow; full suite green | covered | none |
| AC9 500 KB linear rows | guard.test.js #86 timedRun rows (5 per tool; plan lists 4, one extra switch row) | covered | none |
| AC10 BASE-vs-HEAD fuzz, 0 unexplained ask->allow | work/86/fuzz.js (not part of the suite, not rerun) | partial | listed |
| Extra: everyday git commands stay without a decision | guard.test.js #86 "everyday" table | missing | added test |

## Gaps
- [4] AC10 fuzz lives in work/86/fuzz.js and is not run by the suite; a later guard change can regress without it → listed (review records its counts).
- [8] Everyday commands (checkout/switch/clean -n/reset/restore --staged/stash/push) with tails `2>&1`, `| head`, `&& npm test`, `> out.txt` had no allow row → false asks on daily work (added).

## Added tests
- hooks/guard.test.js "everyday git commands" block in the #86 section: 15 commands x 5 tails (bare, `2>&1`, `| head`, `&& npm test`, `> out.txt`) = 75 allow rows per tool, 150 total on Bash and PowerShell. Any ask on these turns it red.

## Failing tests (not committed)
- none. None of the everyday rows asked.

## Checks
- `node --test hooks/guard.test.js hooks/remove-replaced.test.js hooks/session-context.test.js hooks/statusline.test.js` (absolute paths, no cd into the worktree) → 1421 tests, 1420 pass, 0 fail, 1 skipped (pre-existing skip: status line script comparison).
- `git status --short` → only hooks/guard.test.js and work/86/test.md.
- No lint configured in the repo.

## Knowledge candidates
- Everyday-command rows: allow rows for common git commands with common tails, guarding against false asks (seen: #86 test block).

## Out of scope
- Partly quoted option words and push rules' end-of-line reach (already under plan Findings).
