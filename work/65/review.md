# Review #65
VERDICT: changes-requested

## Checks
- `node --test <WT>/hooks/` → 529 tests, 528 pass, 0 fail, 1 skipped (the existing statusline skip)
- `GUARD_SCRIPT=<WT>/hooks/guard.js node --test <BASE guard.test.js>` (the BASE suite run against the HEAD guard) → 446/446 pass: every row from before this item keeps its decision (AC9)
- `GUARD_SCRIPT=<BASE guard.js> node --test --test-name-pattern=... <WT>/hooks/guard.test.js` (the new rows run against the BASE guard) → 31 of 81 fail as expected, including `#65 timing Bash/PowerShell push x repeated` (20 s timeout). So the regression tests do fail without the fix.
- `node --check hooks/guard.js hooks/guard.test.js` → ok (the repo has no lint or build config)
- Hook-process timing, HEAD, 500 KB hostile inputs, Bash and PowerShell (scratchpad timing.js; 30 inputs × 2 dialects). These were the AC8 set plus new attacks on the new code: mention spans with `-C x`, `it's` and `a'b`, 12-option mentions, a mention followed by a real command, `$'` runs, `$'-C'` repeated, `\`/backtick + LF/CRLF continuations, a joined long line + `--force`, a long `-C ... commit -m` message, and whitespace runs → all 77–450 ms. The slowest was `git "-C" x push y` repeated at about 300 ms. Max < 0.5 s.
- Differential fuzz BASE vs HEAD, in process (scratchpad fuzz.js): about 160k random git commands, each in both dialects. The losses (ask → allow) were all "too complex" asks. Almost all are explained by the intended ANSI-C/AC6 fixes. The one real class is reported under Findings.
- 83 everyday git commands × 2 dialects (git push / commit -m / heredoc commit / -C repo / git.exe / PowerShell / continuations; scratchpad everyday.js) → no new ask or deny. The only differences are the intended AC6 `--grep`/`-S "git -C it's"` asks, now gone.

## Spec
- S1/AC1 linear push rules, 500 KB `git push x ` + `--force` → ask < 2 s → met (`aheadTable`, guard.js:137-146; test `#65 timing ... + --force`; measured 193 ms). I checked the lookahead table against the old `.*` semantics (line terminators `\n \r \u2028 \u2029`, `$` = end of input) and found it equivalent.
- S2/AC2 line continuations (Bash `\`+LF, PS backtick+LF/CRLF) → met (`joinContinuations`, guard.js:102-121; sameAskT rows). Even backslash runs (`\\`+LF) are correctly not joined.
- S3/AC3 `git.exe` → met (start regex guard.js:150; rows in both dialects; `git.exe status` allow)
- S4/AC4 quoted option words and `$'-C'` → met (guard.js:190; rows)
- AC5 ANSI-C value → met (gitWordEnd guard.js:54-62; rows)
- S5/AC6 `git log --grep "git -C it's"` no decision → met, but the change is broader than S5 allows (see Findings)
- AC7 `git -C ../repo commit -m "..."` no decision → met (isTextCommand guard.js:426-436). I probed the deny direction: `$(...)`, backtick and `(...)` values, `-c`, and a trailing real delete all keep deny.
- S6/AC8 timings → met (test rows plus my own 60 hostile runs, all < 0.5 s)
- S7 "every existing ask keeps holding apart from the listed fixes", plus plan Out of scope "risky git commands inside quoted arguments of non-text commands keep asking as today" → **wrong** for a git command inside a quoted string run by `cmd /c` (see Findings)
- AC9 pins → met. AC10 a row per command → met.

## Findings
- [Critical] hooks/guard.js:194 + :209. In a quoted git mention, a word that cannot be parsed before the closing quote now ends the match with no decision, and the rest of the span is never checked. That is only safe if the span is never run. It is not safe when the span is run by a shell that does not treat `'` as a quote. Examples, BASE ask → HEAD allow:
  - PowerShell `cmd /c "git -C C:\Users\O'Brien\repo reset --hard"`
  - Bash `cmd /c "git -C C:/Users/O'Brien/repo reset --hard"`
  - Bash `cmd.exe /c "git -C C:/Users/O'Brien/repo push --force origin feature"`
  - PowerShell `cmd /c "git -C C:\Users\O'Brien\repo push origin main"`
  - Bash `cmd //c "git -C C:/O'Brien/repo clean -fdx"`
  - PowerShell `Start-Process cmd -ArgumentList "/c git -C C:\O'Brien\r reset --hard"`

  cmd.exe runs each of these as written: an apostrophe in a Windows path is ordinary, so this is a destructive command passing with no prompt. The plan's Expected section says exactly this is not acceptable. The same gap also drops BASE's rule-reason asks (not just "too complex") for quote splits joined by ssh/eval, e.g. `ssh host "git -C it's" "x' reset --hard"` and `ssh host 'git -C "a' 'b" reset --hard'`. design.md accepts that part as a residual, but it contradicts S7, because BASE's reason there was reset/force-push, not too complex.

  → Fix: when a limited walk hits an unparseable word, do not stop. Read the rest of the span up to the limit as whitespace-separated words and test the rules at each word start; a rule hit returns its reason. Then, if still nothing, rescan the match without a limit and keep any rule reason it finds. Drop only `GIT_TOO_COMPLEX` caused by an unparseable word, and keep budget exhaustion as ask. Add test rows for the commands above (ask, both dialects where they apply) and re-run the AC8 timings.

  I prototyped this in the scratchpad (proto_lib.js). All 9 cmd cases and the 4 ssh/eval cases ask again with the rule reason, and AC6 (`git log --grep "git -C it's"`) stays at no decision in both dialects. (confidence 85)

## Minor
- hooks/guard.test.js:472-485 `sameAskT`/`timedT` duplicate the existing `sameAsk` (:229) and `timedRun` (:286), with a tool parameter and a reason check added. implement.md explains this keeps the #72 merge clean; fold them into the originals after #72.
- hooks/guard.js:197 `if (end > limit) return 'limit'` can only trigger through the Bash backslash / PS backtick skip, and those chars make the text unclean, so no mention walk reaches it. A one-line comment would save a reader from looking for the case.

## Knowledge candidates
- Joined view: the command text with line continuations removed (Bash `\`+LF; PowerShell backtick+LF or CRLF, odd-length runs only). The git scan reads it only after the original text gave no reason (seen: hooks/guard.js joinContinuations / gitAsk).
- Quoted git mention: a `git` match inside a whole-word quoted span of clean text with no `$`. Its words are read only up to the closing quote (seen: hooks/guard.js gitScan mentionLimit).
- Rule: a shell that runs a quoted string may not share Bash/PowerShell quoting (cmd.exe treats `'` as ordinary), so text inside a quoted span cannot be assumed to be only a mention (seen: this review, cmd /c finding).

## Out of scope
- `bash -c 'git -C "it'"'"'s dir" reset --hard'` (the common `'"'"'` idiom) gets no decision in BASE and in HEAD: the span is not a whole word, and the BASE parse already misses it. Pre-existing, hooks/guard.js gitWordEnd.
- `git push origin x --force)` or `--force"` (flag followed by `)` or `"`) and `git clean --force` are not caught. Pre-existing, rules at guard.js:24-27 (BASE) / FORCE_TOKEN; partly listed in design.md Out of scope.
- `git reset HEAD~1` / `git checkout -- <file>` get no decision. Pre-existing rule choice, not part of this item.
