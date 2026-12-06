# Design #86
## Constraints
- Scope is the git rules and their readers only: hooks/guard.js lines 20-200 (rule table, word readers, force tokens, argument index, clean/checkout/restore/switch readers) and 314-346 (push FORCE_TOKEN, gitScan `ctx` and rule wiring). #82 changes the delete scan in parallel: do not touch `deleteDeny` or anything after guard.js:430. Every new test row goes in one new block appended after the #84 block (guard.test.js:868-905), headed `// ==== #86: ...`, wrapped in its own `{ }` with local names (`PS86`, `rep86`, `LC86`, an `asks86(cmds, keyword)` helper shaped like the #84 `asks`, guard.test.js:874), so the branches merge without conflicts.
- Checked against the code, explore.md is correct: `nextWord` (guard.js:39-47) returns null at `<`/`>`, so every reader stops at a redirection. `buildCheckoutIndex` (guard.js:64-82) counts `<`/`>` as argument ends (line 78). `cleanForces` (guard.js:83-98) crosses newlines through `nextWord` and, after a path word, looks for a force token anywhere later in the text (`ctx.lastCleanForce`, guard.js:92, 338). `restoreWord` (guard.js:137-150) ends at any newline or a word-start `#` and skips only the Bash backslash-newline. The reset rule is a bare regex (guard.js:25).
- No ask may be lost outside the clean exception (plan.md:23, AC10). What BASE does today, which the new code must still cover:
  - checkout counts a redirection fd word (`2` in `2>x`) as skipped (guard.js:119);
  - checkout keeps reading option words past a line break (`git checkout main` + LF + `-f` asks, guard.test.js:895) and stops only at a later-line non-option word (guard.js:117);
  - restore counts an fd word (`git restore 2>x`) as a path and asks;
  - a quoted `"--"` / `"--staged"` / `"-s"` is a plain word for every reader (BASE reads `"--staged"` as a path and asks, plan.md:36).
  So new code may only add `return true` paths or read further, except clean's lookup, which may stop at the argument end.
- Linear on 500 KB (AC9, existing rows guard.test.js:600, 771, 777, 789-790): each reader reads at most MAX_GIT_OPTIONS words (guard.js:21). Any per-text table is built once per scanned view in one right-to-left pass and cached in `ctx`, as `buildCheckoutIndex` and `aheadTable` (guard.js:318-326) do. Reset cannot use a word loop: `git reset x ` repeated on one line would hit the cap and turn the existing allow row (guard.test.js:600) into an ask. Reset must use a per-text token table.
- The order of the rules decides the reason. The existing reset regex (guard.js:25) stays first and unchanged, so every reset form that asks today keeps its reason (`git reset` + LF + `--hard`, `--hard-x`). Existing reason texts are not reworded (plan.md:30).
- Views: `gitAskChain` (guard.js:295-303) also scans the joined view, without continuations, and the quote-idiom view. Continuations that the original view misses are still caught there.
- Tests: node:test, rows through the real script. Use `table` (guard.test.js:13), `reasonOf` (228), `timedRun` (286, 2 s) and `KB500` (221). Every row runs for `['Bash', 'PowerShell']` unless the criterion names one tool. Run `node --test hooks/` from the worktree root. The BASE guard is `git show b67a847:hooks/guard.js` (status.md:1), copied to the scratchpad and selected with `GUARD_SCRIPT` (guard.test.js:6).
- In-process judging (for the fuzz): guard.js has no exports. The stdin handler (guard.js:1218-1231) runs `maskMentions(cmd, dialect)` and then `decide(text ?? cmd, ps)` (guard.js:869). Both are top-level function declarations, so a `vm` context exposes them. This is the precedent from #84 (work/84/review.md:8).

## Assumptions
- **Shared argument end** = `nextTerm` of one per-text index: the first unhidden (outside a quote, same quote model as guard.js:67-71) character at or after a position that is one of:
  - LF or CR, unless it is part of a continuation of the tool's dialect (Bash: LF after an odd-length run of `\`; PowerShell: LF or CR LF after an odd-length run of backticks, as in `joinContinuations`, guard.js:268-287);
  - `;` or `|`;
  - `&`, unless the character before it is `<`/`>` or the character after it is `>` (`2>&1`, `>&2`, `&>x` are redirections);
  - `#` at position 0 or after whitespace.

  `<` and `>` are no longer ends. Clean, restore and switch measure the end from the first position after the keyword's whitespace, so the one whitespace character the rule regex consumed (`clean\s`, which may be an LF) is not an end. Checkout already behaves this way today.
- Checkout keeps BASE's word walk: its lookup ends at the shared end, but an option word on a later line still asks (guard.js:113-117, row guard.test.js:895). This is stricter than the plan's end definition, only in the ask direction, which plan.md:23 permits. Dropping it would lose an existing ask row (AC8).
- A redirection fd word (digits or `*` directly followed by `<`/`>`) is skipped by checkout (as today) and by switch. Restore and clean read it as an ordinary word, as BASE does. A redirection target (`x` in `2>x`, `1` in `2>&1`) is an ordinary word for every reader (plan.md:52).
- A quoted `;`, `&`, `|`, `(` or `)` still ends the word walk of the shared reader, as `nextWord` does today. Only the table lookups (clean, checkout, reset) see past it. This keeps every reader at least as far-reaching as BASE.
- New reset reason: `git reset --hard / --merge / --keep discards uncommitted work`. It applies only where the old `reset\s+--hard\b` rule does not match.
- The fuzz decides the clean exception by construction. The generator records whether it put a clean force token (plain or fully quoted) inside clean's own argument segment, meaning before the first separator element it emitted. A loss counts as the exception only for a clean command with no such token. Every other loss is listed for the Reviewer.

## Tasks
1. Make redirections and continuations stop ending the arguments in the per-text index, so that checkout's later-force lookup sees past them.
   - Replace `buildCheckoutIndex` with `buildArgIndex(text, ps)`, which returns `{ nextTerm }` per the shared-end Assumption.
   - Add `nextTokenTable(text, token)`: an Int32Array(n+1) holding the nearest token start at or after each position, or -1, built in one right-to-left pass like guard.js:74-76.
   - In `gitScan`'s ctx, cache the index (built lazily with `ps`) and one table per token. Add `ctx.argEnd(p)` and a generic `ctx.tokenIn(token, p)` (table[p] !== -1 && table[p] < nextTerm[p]).
   - Make `checkoutForceIn` use `tokenIn(CHECKOUT_FORCE_TOKEN, p)`.
   - Rows, both tools, ask with "local changes": `git checkout main a.js 2>x -f`, `git checkout main a.js 2>&1 -f`, `git checkout main a.js <x --force`.

   files: hooks/guard.js, hooks/guard.test.js | covers: AC1
2. Add the shared word reader `argWord(text, i, ps)`, next to `nextWord`. It behaves like `nextWord`, but:
   - in its whitespace skip it also steps over a dialect continuation at word start (Bash `\` + LF; PowerShell backtick + LF or CR LF);
   - it steps over redirection operator characters (`<`, `>`, `&` directly after them, and `&` directly before `>`) and then goes on to the next word;
   - it still returns null at the end of the text or at any other `isSep` character.

   It does not stop at line ends: each reader checks the word start against `ctx.argEnd`. Use it in `checkoutDiscards` in place of `nextWord`; the fd skip (guard.js:119) and the later-line check (guard.js:117) stay. Rows, both tools, ask with "local changes": `git checkout main 2>x a.js -f`.

   files: hooks/guard.js, hooks/guard.test.js | covers: AC1
3. Move `switchDiscards` onto the shared reader. Compute `end = ctx.argEnd(i)` once, read with `argWord`, and treat a word starting at or after `end` as the end. Skip an fd word (word directly followed by `<`/`>`) without counting it. Pass `ctx` in the switch rule tuple (guard.js:33). Rows, both tools:
   - ask with "local changes": `git switch main 2>x --discard-changes`, `git switch main 2>x -f`;
   - no decision: `git switch main >x`, `git switch main 2>x; rm -f x`.

   files: hooks/guard.js, hooks/guard.test.js | covers: AC1, AC4
4. Move `restoreDiscards` onto the shared reader. Use `argWord` plus the `end` check for every read, including the `-s`/`--source` value and the word after `--`. Delete `restoreWord`, which is no longer used. Pass `ctx` in the restore rule tuple (guard.js:32). An fd word stays a path. The existing #76/#78 restore rows (guard.test.js:628-640, 792-807, including the Bash continuation rows) must keep their decisions. Rows, both tools:
   - ask with "local changes": `git restore --staged a.js 2>x --worktree`;
   - no decision: `git restore --staged a.js 2>&1 && echo --worktree`.

   files: hooks/guard.js, hooks/guard.test.js | covers: AC1, AC4
5. Bound `git clean` by the shared end. In `cleanForces`, compute `end = ctx.argEnd(i)` and read with `argWord` plus the `end` check, including the `-e`/`--exclude` value. After a non-dash word, return `ctx.tokenIn(CLEAN_FORCE_TOKEN, r[0])` instead of `ctx.lastCleanForce() > r[0]`. Delete `lastTokenIn` and `lastCleanForce`, which are no longer used. Rows, both tools:
   - no decision: `git clean -n src` + LF + `tail -f log`, `git clean -n` + LF + `rm -f x`, `git clean -n src; tail -f log`, `git clean -n src && rm -f x`, `git clean -n src # -f`, `git clean -n src 2>&1 | grep -f pats`;
   - ask with "untracked": `git clean src 2>x -f`, `git clean src -f`, `git clean -d src -f`, `git clean src --force`, `git clean -n src 2>x -fd`, `git -C x clean src -f`;
   - Bash only, ask with "untracked": `git clean src \` + LF + `-f`;
   - PowerShell only, ask with "untracked": `git clean src` + space + backtick + LF + `-f`.

   files: hooks/guard.js, hooks/guard.test.js | covers: AC1, AC2, AC3
6. Read fully quoted option words in `git clean`.
   - Add `quotedContent(w)` next to `quotedForceWord`. It returns the inner text when the whole word is one `"..."` or `'...'` span (length >= 2, same quote at both ends, no such quote inside), otherwise null.
   - In `cleanForces`, before the raw-word handling: a quoted word whose content starts with `--force`, or whose content's short letters hold f/F, returns true. Otherwise the raw word is handled as today, so a quoted word only adds an ask.
   - Extend `CLEAN_FORCE_TOKEN` with whole-word quoted alternatives: `"--force"`, `'--force'`, and `"`/`'` + a short group holding f/F (`-` + letters other than f + f/F + letters) + the same quote. Each is followed by whitespace, a separator, a quote or the end. There are no nested quantifiers; the first letter class excludes f.
   - Rows, both tools, ask with "untracked": `git clean "-f"`, `git clean '-fd'`, `git clean "--force"`, `git clean src "-f"`.

   files: hooks/guard.js, hooks/guard.test.js | covers: AC5
7. Ask on `--hard`, `--merge` or `--keep` anywhere in reset's own arguments.
   - Add a sticky case-insensitive `RESET_MODE_TOKEN`: one whitespace character, then `--hard`, `--merge` or `--keep`, plain or as a whole `"..."`/`'...'` word, followed by whitespace, a separator, a quote or the end.
   - Add a rule right after the existing reset rule (guard.js:25): `/reset\s/iy`, the new reason from Assumptions, and a reader that asks when `nextTokenTable(RESET_MODE_TOKEN)[i - 1]` is not -1 and is below `ctx.argEnd(i)`. There is no word loop.
   - Rows, both tools, ask with "reset": `git reset -q --hard`, `git reset HEAD~1 --hard`, `git reset --merge`, `git reset --keep HEAD~1`, `git reset -q HEAD~1 --merge`, `git reset HEAD~1 "--keep"`, `git reset "--hard"`, `git reset '--hard' HEAD~1`.

   files: hooks/guard.js, hooks/guard.test.js | covers: AC5, AC7
8. Read the fully quoted `-D` and `.` in their regex rules.
   - branch rule (guard.js:28): `branch\s+` followed by `-D\b`, `"-D"` or `'-D'`, still case-sensitive and `lowerOnly`.
   - checkout/restore dot rule (guard.js:29): the `.` may also be `"."` or `'.'`; the trailing group is unchanged.
   - Rows, both tools: ask with "branch" for `git branch "-D" x` and `git branch '-D' x`; ask with "local changes" for `git checkout "."` and `git checkout '.'`.

   files: hooks/guard.js, hooks/guard.test.js | covers: AC5
9. Read fully quoted options in `git restore` and `git switch`.
   - restore: a quoted word whose `quotedContent` is a `--worktree` abbreviation (`longAbbrev`) or a short group holding `W` before any `s` sets `worktree`. The word otherwise stays a path, as today.
   - switch: replace the `quotedForceWord` test (guard.js:192) with a check on `quotedContent`: a `--discard-changes` abbreviation or `forceWord(content, 'c')` returns true. Otherwise the raw word is handled as today, so a quoted `"--"` never returns false.
   - Rows, both tools, ask with "local changes": `git restore --staged "--worktree" a.js`, `git restore --staged '-W' a.js`, `git switch "--discard-changes" main`, `git switch main '--discard-changes'`.

   files: hooks/guard.js, hooks/guard.test.js | covers: AC6
10. Read fully quoted words in the stash and push force rules.
    - stash rule (guard.js:34): `drop`/`clear` plain with `\b`, or as a whole `"..."`/`'...'` word.
    - `FORCE_TOKEN` (guard.js:315): add whole-word `"--force"`, `"-f"`, `'--force'` and `'-f'`, each followed by whitespace, a separator, a quote or the end. The plain alternatives are unchanged.
    - Rows, both tools: ask with "stash" for `git stash "drop"` and `git stash 'clear'`; ask with "Force push" for `git push "--force" origin feature` and `git push origin feature '-f'`.

    files: hooks/guard.js, hooks/guard.test.js | covers: AC6
11. Pin the everyday and quoted-safe forms.
    - Rows, both tools, no decision: `git reset --soft HEAD~1`, `git reset --mixed HEAD~1`, `git reset HEAD a.js`, `git reset -q`, `git reset "--soft" HEAD~1`, `git clean "-n" src`, `git branch "-d" x`, `git checkout "main"`, `git switch "main"`, `git stash "pop"`, `git stash 'list'`, `git push "--force-with-lease" origin feature`, `git push origin "feature"`.
    - Also rows, both tools, no decision: `git checkout main 2>&1`, `git checkout main a.js 2>&1 | grep -f pats`, `git checkout main a.js > log; rm -f x`.
    - Run `node --test hooks/` and confirm that it passes with no existing row edited or removed.

    files: hooks/guard.test.js | covers: AC4, AC8
12. Prove that the changed readers stay linear. Add `timedRun` rows in the #86 block, both tools, each input repeated to 500 KB with `rep86`:
    - `git checkout a b 2>x ` + `-f`: ask, "local changes";
    - `git reset x ` + `--hard`: ask, "reset";
    - `git clean -n x` + LF + `tail -f y` + LF, repeated: no decision;
    - `git stash "x" `: no decision;
    - `git switch main 2>x ` + `-f`: ask, "local changes" (redirection step-over).

    The existing rows `git reset x repeated`, `git clean -x repeated`, `git checkout x repeated` (guard.test.js:600), `78 clean x repeated` (+ `-f`) (789-790) and `84 checkout a b repeated` (899) stay untouched and must keep their decisions.

    files: hooks/guard.test.js | covers: AC9
13. Write the BASE-vs-HEAD differential fuzz script that the Tester or Reviewer runs. Usage: `node work/86/fuzz.js <base guard.js> <head guard.js> [count=100000] [seed=1]`.
    - **Loading:** load each guard into its own `vm` context with a stub `process` (stdin `setEncoding`/`on` chainable no-ops, stdout `write` no-op) and `console`. Judge each command per tool the way the stdin handler does: `maskMentions(cmd, dialect)` with a fallback to `cmd` on a throw, then `decide(text, ps)`.
    - **Generator:** a mulberry32 PRNG builds at least `count` commands per tool. They mix:
      - checkout, switch, restore, clean, reset, branch, stash and push, optionally after `git -C x`;
      - option words plain, fully quoted and partly quoted (`-"f"`, `"-"f`, `--"hard"`);
      - paths and commits;
      - redirections (`>x`, `>>x`, `2>x`, `2> x`, `<x`, `2>&1`, `>&2`, `&>x`, `*>x`);
      - separators (LF, CR LF, `;`, `&&`, `||`, `|`, `&`) and `#` comments;
      - continuations (`\` + LF, backtick + LF, backtick + CR LF);
      - follow-on commands with f-like flags (`tail -f`, `rm -f`, `grep -f`, `curl -fsSL`, `Select-Object -First`).
    - **Clean tag:** for clean commands the generator records whether a plain or fully quoted clean force token sits in clean's own segment (see Assumptions).
    - **Output:** per tool, print the totals, ask→no decision split into clean exception and other, any deny change, no decision→ask, and reason changes. Print every "other" loss in full, and up to 20 clean-exception examples. Exit 1 if any "other" loss exists.
    - **Self-check:** HEAD vs HEAD reports 0 differences. Note the command line and the self-check result in implement.md for the Tester and Reviewer.

    files: work/86/fuzz.js | covers: AC10

## Coverage
Coverage: 10/10; unserved tasks: none

## Out of scope
- `>|` (Bash noclobber redirection): its `|` stays an argument end, so words after `>|` are not read as the command's own arguments. Rare form, in no criterion; BASE already ended at the `>` (guard.js:78).
- A quoted `;`/`&`/`|` ends the shared reader's word walk, while the index lookups see past it. This is the same as BASE's `nextWord` (guard.js:43); aligning them could make the readers read further, which is not asked for.
- PowerShell `&` (call operator) mid-line counts as an argument end for clean and reset, as it already does for checkout (guard.js:78).
- The `git clean` + LF + first word on the next line case still reads that line, as checkout does, because the rule regex's `\s` consumes the line break (guard.js:26, 31). Fail closed; no criterion asks to change it.
