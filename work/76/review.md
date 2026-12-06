# Review #76
VERDICT: changes-requested
## Checks
- `node --test hooks/guard.test.js` (HEAD suite, HEAD guard) → 656 pass, 0 fail
- BASE `hooks/guard.test.js` with `GUARD_SCRIPT` set to the HEAD guard → 599 pass, 2 fail. Both failures are the intended S6 row (`#65 timing Bash|PowerShell git restore x repeated`), nothing else.
- HEAD `hooks/guard.test.js` with `GUARD_SCRIPT` set to the BASE guard → 31 fail, all of them #76 rows (the AC1 quote-idiom row included). So the new rows fail without the fix.
- `grep -c "sameAskT\|timedT" hooks/guard.test.js` → 0
- Differential fuzz, BASE guard vs HEAD guard, both dialects, random git commands built from clean/checkout/restore/reset/push/branch words, options and separators:
  - 500,000 inputs with ASCII separators only → 0 cases where BASE asked or denied and HEAD gave less.
  - 200,000 inputs that also use Unicode whitespace → 992 such cases, all of them `git clean <unicode space>-f…` (see Findings).
- Everyday git, HEAD vs BASE (both tools). These all get no decision, the same as BASE: `git checkout main`, `git checkout -b x [origin/x]`, `git checkout -`, `--track`, `--detach`, `--orphan`, `git restore --staged a` / `-S a` / `--staged -- a` / `--staged .`, `git clean -n` / `-nd` / `--dry-run` / `-n -e x`, `git reset HEAD~1` / `--soft` / `--mixed` / `src/a.js`, `git push --force-with-lease[=…] origin feature`, `git switch`, `git stash`. The only new ask among them is `git restore -SW a.js`, which is intended (it discards working-tree changes).
- Timing, 500 KB hostile inputs, HEAD guard spawned like the tests, both tools, 24 shapes: clean `-e` chains, clean then 500 KB of spaces then `-f`, `checkout -q` / `- -` / `x y` repeated, `restore --staged -q` / `-s v` repeated, a 500 KB path word, the quote idiom (alone, in `bash -c`, combined with line continuations), `--force-with-lease)` / `"` repeated, `x."` repeated, `cmd /c` → slowest 443 ms (PowerShell, quote idiom inside `bash -c`). Nothing came near 2000 ms.
- Windows PowerShell 5.1 `PSParser::Tokenize("git clean <U+00A0>-f")` → `[Command:git] [CommandArgument:clean] [CommandParameter:-f]`. The same holds for `clean<NBSP><NBSP>-f` and `clean <U+2003>-fdx`.
## Spec
- AC1 quote idiom `bash -c 'git -C "it'"'"'s dir" reset --hard'` asks → met (guard.js:184-198 `quoteIdiomView` and `gitAsk`; #76 block `table('ask', …)`; fails against BASE)
- AC2 `--force)` / `--force"` ask with the same reason; `--force-with-lease)` / `"` get no decision; both tools → met (guard.js:201; #76 `sameAsk`/`table` rows)
- AC3 `clean --force`, `-d --force`, `-d -f` ask with the same reason; `-f`/`-fd`/`-fdx` still ask; `-n` gets no decision → met (guard.js:26, 45-59; #76 rows)
- AC4 `cmd /c "git checkout ."` / `"git restore -- ."` ask → met (guard.js:29; #76 rows)
- AC5 `checkout -- p` / `HEAD -- p` ask with "local changes"; `main` / `-b x` / `x` get no decision → met (guard.js:30, 60-71; `askLocal` rows)
- AC6 the four restore forms ask; `--staged p` / `-S p` get no decision → met (guard.js:31, 72-91; `askLocal` rows)
- AC7 timing rows → met (guard.test.js #65 Task 8 unit `git restore --staged x `; #76 `timedRun` rows); I also timed them myself, see Checks
- AC8 soft/mixed reset gets no decision, `--hard HEAD~1` asks → met (#76 tail tables; no guard change)
- AC9 the old suite passes except the S6 row → met (599/2, see Checks)
- AC10 helpers folded → met (0 hits; `sameAsk` and `timedRun` take the tool and the reason)
- S8 "no current ask or deny becomes anything else" → wrong. `git clean` with a Unicode space before the force flag asked at BASE and gets no decision at HEAD (see Findings).
- Issue item 4 (decision on `git reset HEAD~1`) → recorded in plan.md (Assumptions and Answers Q3). Writing it into the issue itself is the SM's step.
- Scope creep: none found. The shared `timedRun` timeout went from 10000 to 20000 ms; implement.md records this and it is harmless.
## Findings
- [Critical] hooks/guard.js:36-43 (`nextWord`), used by `cleanForces` at guard.js:45. The old clean rule `clean\s+-[a-zA-Z]*f` used the regex class `\s`. The new reader skips and splits words only on `isSpace` (ASCII whitespace). A non-ASCII space after `clean` (NBSP, U+2003 em space, U+3000 ideographic space, U+FEFF and others) therefore turns BASE's ask into no decision. Examples: `git clean <U+00A0>-f`, `git clean<U+00A0><U+00A0>-f`, `git clean <U+2003>-fdx` (Bash and PowerShell). Windows PowerShell tokenizes these as `git clean -f`, so on the PowerShell tool an untracked-file wipe now runs without asking. This breaks S8 and the "no ask may turn into an allow" rule. → In `nextWord`, test for whitespace with the same class the old regex used (for example `const isWs = (c) => /\s/.test(c)` for both the skip loop and the word-end loop). Keep `isSpace` unchanged for `gitWordEnd`. Add a #76 row on both tools: `sameAsk('git clean  -f', 'git clean -f', tool)` and `sameAsk('git clean  -fdx', 'git clean -f', tool)`. (confidence 95)
## Minor
- hooks/guard.js:80-81 `restoreDiscards` decides at the first path word. Options after the path are never read, so `git restore --staged a.js --worktree` and `git restore --staged a.js -W` get no decision, even though git accepts options after paths and these discard working-tree changes. Not a regression (BASE also gave no decision), and no criterion covers it.
- hooks/guard.js:29 and :201. The new `"` end class also fires on quoted mentions that are not text commands. `git log --grep "git checkout ."`, `git log --grep "git clean --force"` and `git push origin feature && gh pr create --body "see -f"` gave no decision at BASE and now ask. This is consistent with existing asks such as `git log --grep "git clean -f"` and only adds asks, so it is acceptable.
## Knowledge candidates
- Guard whitespace parity: a hand-written word reader that replaces a guard regex must treat as whitespace everything the regex's `\s` did. PowerShell's tokenizer treats Unicode spaces (NBSP, em space) as separators, so a narrower class lets a command through. (seen: guard.js `nextWord` vs the old `clean\s+` rule; PSParser check in this review)
- Git view: one of the texts the git scan reads in turn (original, then joined, then quote-idiom). A later view is scanned only when the earlier ones gave no reason, so it can only add an ask. (seen: guard.js `gitAsk`)
- Argument check: a rule keyword (`clean`, `checkout`, `restore`) is matched at a word position, then a bounded reader of up to `MAX_GIT_OPTIONS` words decides. Hitting the cap fails closed. (seen: guard.js `gitRules` 4th element)
## Out of scope
- hooks/guard.js:100 / :271 (`gitWordEnd`, `walk`). The walk splits words on ASCII whitespace only, so `git -C x<U+00A0>reset --hard` and `git --no-pager<U+00A0>reset --hard` get no decision at BASE and at HEAD. This gap existed before the change; it is a candidate for a new issue.
- `git checkout -f` / `--force`, `git switch --discard-changes` / `-f`, `git stash drop` / `clear` get no decision (already listed in plan.md Findings).
