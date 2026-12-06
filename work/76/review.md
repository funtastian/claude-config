# Review #76
VERDICT: changes-requested
Round 2 (commit 820c396 on top of round 1).
## Checks
- `node --test hooks/guard.test.js` (HEAD suite, HEAD guard) → 682 pass, 0 fail
- BASE `hooks/guard.test.js` with `GUARD_SCRIPT` set to the HEAD guard → 599 pass, 2 fail. Both failures are the intended S6 row (`#65 timing Bash|PowerShell git restore x repeated`). Nothing else changed.
- I probed BASE, round 1 (34fa4ac) and HEAD in-process, both tools:
  - Round 1 Critical is fixed. `git clean <X>-f` and `git clean<X><X>-fdx` ask again for X = U+00A0, U+2003, U+3000, U+FEFF, U+2028 and U+0085, the same as BASE. Round 1 gave no decision. U+180E and U+200B get no decision on BASE and on HEAD; neither is JS `\s`, so this is parity.
  - Round 1 Minor is fixed. `git restore --staged a.js --worktree`, `--staged a.js -W` and `a.js -S -W` ask. `--staged a.js` and `a.js --staged` get no decision.
  - The new round-2 rows fail on the round-1 guard (round 1 gave no decision on all of them), so they test the fix.
- Differential fuzz (random git commands built from clean/checkout/restore/reset/push/branch/switch/stash, options, ASCII and Unicode whitespace, newlines, line continuations, `bash -c '`, `cmd /c "`, the quote idiom, separators):
  - Seeds 7 and 11, 200,000 inputs each: 0 cases where BASE asked or denied and HEAD gave less.
  - Round 1 → HEAD: 623 ask→allow cases on seed 7. All of them are `restore` with a staged flag after a path and no worktree flag, which is the intended change. After filtering those out, seed 11 gave 0 cases. The generator never put a staged flag on a later line, so it missed the finding below. I found that by hand.
- Timing, 500 KB inputs, HEAD guard spawned like the tests, both tools, 14 shapes aimed at the `/\s/` test and the restore reader:
  - Shapes: NBSP/em-space runs after `clean` and `restore`, `git restore<NBSP>--staged<NBSP>x<NBSP>` repeated, `git restore --staged x` repeated with space and with newline, `restore` / `restore --staged` repeated with no `git`, `-s v` repeated, `checkout<EM>x` repeated, U+FEFF words, `clean -e<NBSP>x` repeated, `git restore --staged -- x` repeated.
  - Slowest: 289 ms (`checkout<EM>x` repeated). Nothing came near 2000 ms.
## Spec
- AC1 quote idiom → met (unchanged since round 1; row passes)
- AC2 `--force)` / `--force"` → met
- AC3 `git clean` force forms → met. Unicode-space forms ask again (round-2 rows in the #76 block).
- AC4 `cmd /c "git checkout ."` / `"git restore -- ."` → met
- AC5 `checkout -- p` asks → met
- AC6 `git restore p` asks → partly wrong in round 2. The listed one-line forms ask, but `git restore p` followed by a newline and a word like `-S` gets no decision (see Findings).
- AC7 timing → met as amended. `git restore --staged x ` repeated now asks within 2000 ms instead of getting no decision.
  - Deviation verdict: acceptable as a usability cost. It fails closed, it only adds asks, and it asks rather than denies.
  - It affects only `git restore --staged` with 11 or more paths. The reader asks once it has read 12 words, counting `--staged`, so the cap is reached at 12 words, not "more than 12".
  - `git restore --staged -- <paths>` and `git restore --staged .` still get no decision at any length.
  - Not counting path words would make the scan quadratic. That is plausible from the code: each `restore` keyword would read to the end of the text.
  - The cost is a little wider than implement.md says. Words on later lines count too, so `git restore --staged x` followed by a newline and a long `git commit -m "…"` asks.
  - The SM should amend plan.md AC7/S6 ("no decision" → "ask") so the plan matches the code.
- AC8 reset → met
- AC9 old suite → met (599/2, the S6 row only)
- AC10 helpers folded → met
- S8 "no current ask or deny becomes anything else" → met against BASE (fuzz above, the Unicode probes).
- Scope creep: none.
## Findings
- [Critical] hooks/guard.js:73-92 `restoreDiscards`. Round 2 keeps reading past path words. `nextWord` treats a newline as whitespace and `#` as an ordinary word, so the reader also reads words from the next command or from a comment. A later short option containing `S` then sets `staged` and turns the restore ask into no decision. I checked these against round 1 (ask) and HEAD (no decision):
  - `git restore src/a.js` + newline + `git log -S foo --oneline` (Bash)
  - `git restore src/a.js` + newline + `ls -S` (Bash)
  - `git restore src/a.js` + newline + `sort -S 1M x` (Bash)
  - `git restore src/a.js # see -S` (Bash)
  - `git restore src/a.js` + newline + `Select-String -Path x -Pattern y -SimpleMatch` (PowerShell)
  In every case the working-tree discard now runs without asking. Capitalised PowerShell parameters (`-SimpleMatch`, `-Skip`, `-Stream`, …) make this easy to hit in multi-line PowerShell. This is an ask→allow change against round 1 inside the new AC6 rule.
  Fix: once a path word has been read, later words may only set `worktree`, never `staged`. Words read after the restore command's own words can then only add asks, and the change fails closed. Update the round-2 allow row `git restore a.js --staged` to ask, or drop it; no criterion needs it.
  Optional: also end the restore arguments at a newline, to cut the false asks from later lines. Line continuations are still covered by the joined view.
  Add rows on both tools: `git restore src/a.js` + `\n` + `git log -S foo` asks with "local changes"; `git restore src/a.js # -S` asks. (confidence 90)
## Minor
- hooks/guard.js:85. `if (w[0] !== '-') { paths = true; continue; }    if (w === '--staged') staged = true;` puts two statements on one line, and the `else if` chain continues on the next line. It works because of the `continue`, but it reads like an edit slip. Split the line.
- hooks/guard.test.js:624. The Unicode rows use the literal invisible characters, not `\u` escapes as implement.md says. They can't be seen in review, and an editor or formatter that normalizes NBSP or strips U+FEFF would quietly turn them into plain-space rows. Use `' '`, `' '`, `'　'`, `'﻿'`.
- hooks/guard.js:90 `restoreDiscards`. In an attached source value such as `-sStaging`, the short group is read as letters, so a capital `S` in the value sets `staged`. `git restore -sStaging a.js` gets no decision, while `-sHEAD a.js` asks. This was the same in round 1, and BASE had no rule here. Stop reading the letter group at `s`, because the rest is its value.
## Knowledge candidates
- Guard reader scope: an argument reader in gitRules that reads past the first operand also reads words of later commands (newline and `#` are not separators in `nextWord`). Flags read from those words may only add asks, never remove one. (seen: guard.js `restoreDiscards`, this review)
- Word cap semantics: the argument readers ask once they have read `MAX_GIT_OPTIONS` (12) words, even if the text ends right there. So 12 words fail closed, not 13. (seen: guard.js `cleanForces`/`checkoutDiscards`/`restoreDiscards`)
## Out of scope
- hooks/guard.js:891-892 stdin reader. `raw += d` decodes each stdin chunk on its own, so a multi-byte character split across a chunk boundary turns into U+FFFD. A spawned `git clean <NBSP x 100000>-f` gets no decision on both BASE and HEAD, while the same text in-process asks. Only very large inputs (over about 64 KB) with a non-ASCII separator at a chunk boundary are affected. Fix with `process.stdin.setEncoding('utf8')`; this is a candidate for a new issue.
- `git restore --pathspec-from-file=list.txt` (discards working-tree changes) gets no decision on BASE, round 1 and HEAD.
- Carried over from round 1: `gitWordEnd`/`walk` split only on ASCII whitespace (`git -C x<NBSP>reset --hard`), and `git checkout -f`, `git switch --discard-changes`, `git stash drop/clear` get no decision.
