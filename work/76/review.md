# Review #76
VERDICT: approve
Round 3: commit 686d784, on top of round 2 (820c396). Round 3 changed only `restoreDiscards` and the new `restoreWord` in hooks/guard.js, plus 8 rows in the #76 block of hooks/guard.test.js.
## Checks
- `node --test hooks/guard.test.js` (HEAD suite, HEAD guard) → 702 pass, 0 fail (88 s)
- BASE `hooks/guard.test.js` with `GUARD_SCRIPT` set to the HEAD guard → 599 pass, 2 fail. Both failures are the intended S6 row (`#65 timing Bash|PowerShell git restore x repeated`). No other row changed decision.
- HEAD `hooks/guard.test.js` with `GUARD_SCRIPT` set to the round-2 guard (820c396) → 686 pass, 16 fail. The 16 failures are exactly the 8 new round-3 ask rows on both tools:
  - `git restore a.js --staged`
  - the 4 newline rows (`git log -S`, `ls -S`, `sort -S`, `Select-String … -SimpleMatch`)
  - the 2 `#` rows
  - `git restore -sStaging a.js`
  So the new rows test the fix. The new allow row `git restore -sHEAD --staged a.js` passes on both guards, as it should.
- In-process probe of BASE, round 1, round 2 and HEAD on both tools (38 hand-picked inputs). Round 2's Critical is fixed. Every input from the round-2 finding asks on HEAD: newline plus `git log -S`, `ls -S` or `sort -S`, `\r\n` plus `ls -S`, `# see -S`, `#-S`, PowerShell `-SimpleMatch`, and `bash -c 'git restore a.js' -S`. A Bash `\`-newline continuation into `--worktree` still asks through the joined view, and so does a PowerShell backtick continuation. A `\` on the PowerShell tool and a backtick on the Bash tool are not continuations there, so `--worktree` on the next line is a separate command and gets no decision. That matches the shell.
- Oracle fuzz (git semantics, with option permutation and `-s` value handling). Generated `git restore`/`checkout -- `/`clean` commands, plus random trailers: a newline or CRLF followed by another command with `-S`/`--staged`/`-SimpleMatch`, a `#` comment, `;`, `&&`, `|`, `||`, a `cd x &&` prefix, `bash -c '…'`, `cmd /c "…"`, and global options. Seeds 7 and 11, 200,000 inputs each, both tools:
  - Discards the HEAD guard does not ask about: 0. That covers about 198k restore, 97k checkout and 105k clean inputs.
  - Inputs that ask but discard nothing (fail closed, accepted): about 7.1k restore, 8.0k checkout and 300 clean per seed.
- Differential fuzz. Random multi-command git text with ASCII and Unicode whitespace, U+2028, `\`/backtick continuations, `#`, separators, `bash -c` and `cmd /c`. Seeds 7 and 11, 200,000 each. The table counts inputs that asked or denied on the older version and get no decision on HEAD:
  | Compared with | Seed 7 | Seed 11 |
  |---|---|---|
  | BASE | 0 (and 0 deny lost) | 0 |
  | Round 2 | 6265 | 6263 |
  | Round 1 | 10120 | 10117 |
  I classified each of these by the restore keyword's own line, with continuations joined and the line cut at a newline, `#` or a separator. Every round-2 case has no path on that line, so the path came from a later line or a comment. Those were round-2 false asks. Against round 1, one case classified as real: `restore origin -p -s && …`. git rejects that command because `-s` has no value, so nothing is discarded.
- Timing, 500 KB inputs, HEAD guard spawned like the tests, both tools, 18 shapes aimed at `restoreWord` and the restore reader:
  - Shapes: `git restore x\n`, `git restore --staged x\n` and `git restore x # -S\n` repeated; `restore # `, `restore\n` and `restore \r\n` repeated; `-sStaging` and `-s` repeated; `x -S` repeated; an NBSP run and an EM run followed by a newline; NBSP-separated words; long space runs; `\`- and backtick-continuation repeats; `--staged -- x` repeated; AC7 `--staged x` repeated; `-SsW` repeated.
  - Slowest: 642 ms (`git restore --staged -- x ` repeated, Bash). Every shape stayed far under 2000 ms.
## Spec
- AC1 quote idiom → met (row passes).
- AC2 `--force)` / `--force"` → met.
- AC3 `git clean` force forms → met, including the Unicode-space rows, which now use `\u` escapes (guard.test.js:624).
- AC4 `cmd /c "git checkout ."` / `"git restore -- ."` → met.
- AC5 `checkout -- p` asks → met.
- AC6 `git restore p` asks; `--staged p` and `-S p` get no decision → met.
  - Round 2's gap is closed. A word after a path can no longer set `staged` (guard.js:96, 106). The restore arguments end at a newline, `\r` or a `#` word (`restoreWord`, guard.js:74-82).
  - `-sStaging` asks: the short group stops at `s` (guard.js:105-108). Rows are at guard.test.js:629-632.
  - Accepted fail-closed cost: `git restore a.js -S` and `git restore a.js --staged` now ask. git permutes options, so these only unstage; I checked that in a scratch repo: `a.js -S` kept the working-tree content. The round-2 review recommended this trade-off.
- AC7 timing → met as amended in round 2: `git restore --staged x ` repeated asks.
  - plan.md AC7 and S6 still say "no decision" for that row. The SM should amend them, as round 2 noted.
- AC8 reset → met.
- AC9 old suite → met (599/2, the S6 row only).
- AC10 helpers folded → met.
- S8 "no current ask or deny becomes anything else" → met against BASE (differential fuzz above).
- Scope creep: none. Round 3 touched only the restore reader and its rows.
- Round-2 Minors: the split line is fixed (guard.js:96-99). The `\u` escapes are fixed. `-sStaging` is fixed, with an ask row and a `-sHEAD --staged` allow row.
## Findings
- none
## Minor
- hooks/guard.js:100 `restoreDiscards`: abbreviations of `--worktree` are not recognised, and git accepts them.
  - I ran `git restore --work --staged a.js` in a scratch repo, and it discarded the working-tree change. The guard gives no decision on BASE, round 1, round 2 or HEAD. `--worktr -S a.js` behaves the same.
  - This is not a regression, because BASE had no restore rule, and Claude rarely writes abbreviated options.
  - Fix: treat a long option of at least 3 characters that `'--worktree'` starts with as `worktree = true`.
- hooks/guard.js:74-82 `restoreWord`: a fail-closed false ask on the Bash tool.
  - In `git restore \` + newline + `--staged a.js`, the original view reads the lone `\` as a path word. That view asks before the joined view is consulted.
  - git only unstages here. Round 2 gave no decision.
  - It is a rare usability cost, not a safety issue.
## Knowledge candidates
- Restore argument end: the restore reader stops at a newline, `\r`, a `#` word or a command separator. Later lines are separate commands. Only the joined view carries continued lines into the reader. (seen: guard.js `restoreWord`)
- Ask-only after a path: once `restoreDiscards` has read a path word, a later flag may set `worktree` (add an ask) but never `staged` (remove one). Text it should not have read can then only cause false asks. (seen: guard.js `restoreDiscards`)
- git option permutation: git restore and git clean accept options after paths (before `--`). So `git restore a.js -S` only unstages, and the guard asks anyway, failing closed. (seen: scratch-repo probe, this review)
## Out of scope
- `git clean src -f` and `git clean -d src -f` (a force flag after a path; git permutes options) get no decision. `cleanForces` stops at the first path. BASE missed these too, and AC3 doesn't cover them. Candidate for a new issue.
- Carried over from round 2:
  - The stdin chunk-decoding issue in the guard.js stdin reader (`raw += d`).
  - `git restore --pathspec-from-file=…` gets no decision.
  - `gitWordEnd`/`walk` split words only on ASCII whitespace.
  - `git checkout -f`, `git switch --discard-changes` and `git stash drop/clear` get no decision.
