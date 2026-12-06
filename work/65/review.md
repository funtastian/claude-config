# Review #65
VERDICT: approve

Round 2, after the rebase onto main (with #72). BASE b8d2ba5 = `git merge-base main HEAD`. Code diff: hooks/guard.js (+170/-21) and hooks/guard.test.js (+96, one `#65` block after the #72 rows, nothing else touched).

## Checks
- `node --test <WT>/hooks/` → 622 tests, 621 pass, 0 fail, 1 skipped (the existing statusline skip)
- `GUARD_SCRIPT=<WT>/hooks/guard.js node --test <BASE guard.test.js>` (BASE suite incl. #72 rows, run against the HEAD guard) → 531/531 pass. Every row from before this item keeps its decision (AC9, S7). The #72 delete rows are unaffected.
- `GUARD_SCRIPT=<BASE guard.js> node --test --test-name-pattern="#65" <WT>/hooks/guard.test.js` → 26 of 48 named #65 rows fail on BASE, including both `push x repeated` timings (20 s timeout), git.exe, quoted options, continuations and the mention timing. So the regression rows do fail without the fix. The round-2 `cmd /c` rows pass on BASE (BASE asked "too complex"). They guard against round 1's HEAD, which allowed them, so that is expected.
- `node --check hooks/guard.js hooks/guard.test.js` → ok. The repo has no lint or build config (no package.json, no eslint config).
- Differential fuzz BASE vs HEAD, in process (scratchpad r65b/fuzz.js): 100k random git-flavoured commands × 2 dialects. **ask → allow:** 904 Bash and 1204 PS, all of them BASE "too complex" asks, none a BASE rule ask. **allow → ask:** 152 per dialect, from intended changes: `$'-C'` counts as an option, then an unterminated `'` asks "too complex"; `git.exe`; the joined view. **Same ask with a different reason (TC → rule):** 1507 per dialect, which is the fallback scan at work. No deny changed.
- Targeted loss classifier (scratchpad r65b/loss.js): 60k quoted-mention commands (cmd /c, cmd.exe, ssh, sh -c, pwsh, Start-Process, docker exec, xargs, eval…) × 2 dialects. 9285 BASE ask → HEAD allow, all of them BASE "too complex". After removing the apostrophes, BASE gives **no rule ask in any** of them: each risky part is either not risky or one the rules miss in plain spelling too (see Minor 1).
- Whole-hook timing, HEAD, 500 KB hostile inputs (scratchpad r65b/timing.js): 20 inputs × Bash and PowerShell. The set covers the AC1/AC8 inputs plus new attacks on the fallback: repeated mentions followed by `reset --hard`, mentions with `push` words, mixed-case `git`/`GIT` mentions (both caches), one huge span, `cmd /c` O'Brien paths repeated (`/` and `\`), `'x` mentions, a far-away apostrophe, the ssh split, `$'` runs, continuation + `--force`, a long `-C commit` message and a whitespace run. All took 66–285 ms, max 285 ms (< 2 s).

## Spec
- Round 1 Critical (`cmd /c` with an apostrophe path) → **fixed**. HEAD asks with the rule reason for all 6 round-1 commands. It also asks for the ssh/eval quote splits with BASE's reset reason, and for `branch -D`, `checkout . && echo x`, `reset --hard&&echo ok`, `status & git reset --hard` and `-c x=y reset --hard` variants. Code: guard.js:184 marks `bad`, and :195-216 (`wordScan`) reads the rest of the text as whitespace words and tests the rules at each word start. Budget exhaustion still asks (:211). Rows: guard.test.js `Round 2` table block, both dialects.
- Deliberate side effect ("after an unparseable quoted mention, a rule word anywhere later asks") → **accepted**. BASE answered every such command "too complex", so in practice HEAD asks for a subset of what BASE asked for, only with a rule reason. Example: `git log --grep "git -C it's" && echo reset --hard` was ask (too complex) and is now ask (reset). The fuzz found no new rule asks from it in 200k runs. A new ask over a BASE allow needs a contrived quote layout: `ls "git -C it's" ' ' && echo reset --hard`. That is the fail-closed direction, which the plan accepts ("an unneeded prompt is acceptable"). The reason can name a git rule for a non-git word. That is cosmetic. Reading to the end of the text rather than the span is needed for the ssh split cases.
- S1/AC1 linear push rules → met (aheadTable guard.js:113-122; `#65 timing ... + --force`; measured 220 ms)
- S2/AC2 continuations → met (joinContinuations :79-100; sameAskT rows)
- S3/AC3 `git.exe` → met (:127; rows in both dialects)
- S4/AC4 quoted and `$'` option words → met (:178; rows)
- AC5 ANSI-C → met (gitWordEnd :54-62; rows; probe: BASE allow → HEAD ask)
- S5/AC6 `git log --grep "git -C it's"` no decision → met (both dialects; probe and rows)
- AC7 `git -C ../repo commit -m "never git push --force to main"` → met (isTextCommand :502-512; probe BASE ask → HEAD allow)
- S6/AC8 timings → met (rows plus 40 own runs, max 285 ms)
- S7/AC9 every earlier row keeps its decision → met (BASE suite 531/531 on HEAD). The fuzz found no lost rule ask.
- AC10 a row per command, suite passes → met

## Findings
- none

## Minor
- Residual of the round-1 class. Commands of the form `cmd /c "git -C C:\Users\O'Brien\repo push --force"`, `... push -f"`, `... checkout ."` and `... restore -- ."` were BASE ask ("too complex"). In HEAD they get no decision. HEAD answers them the same as the spelling without the apostrophe (`cmd /c "git push --force"` is allowed in BASE too), and S5 asks for exactly this "too complex" ask to be dropped. So the cause is the pre-existing rule gap: a flag or `.` directly followed by `"`. #76 covers `--force"`, but not `checkout ."` / `restore -- ."`. I suggest adding those two to #76. Probes: scratchpad r65b/probe.js and probe2.js.
- guard.js:203-207 `wordScan` applies the lowercase-only `branch -D` rule using the case of the mention's `git`, even for words that are not after that `git`. Harmless: it only narrows an ask that BASE answered "too complex".
- `sameAskT` / `timedT` duplicating `sameAsk` / `timedRun` is deferred to #76 per the SM. Not judged here.

## Knowledge candidates
- Fallback word scan: when a quoted git mention has a word that cannot be parsed, the guard reads the rest of the text as whitespace-separated words and tests the git rules at each word start; a hit asks with that rule's reason, otherwise no decision (seen: hooks/guard.js wordScan, implement.md "Review round 2").
- Rule: a shell that runs a quoted string may not share Bash/PowerShell quoting (cmd.exe treats `'` as ordinary), so text inside a quoted span cannot be assumed to be only a mention (seen: review round 1 and 2, cmd /c rows in guard.test.js).
- Joined view / quoted git mention / clean text: as listed in design.md and round 1.

## Out of scope
- `cmd /c "git push --force"`, `git push origin x --force"` and `git checkout ."`: a flag or `.` followed by `"` misses the rule in BASE and HEAD. hooks/guard.js FORCE_TOKEN :111 and the checkout/restore rule :29. `--force"` is tracked in #76.
- `bash -c 'git -C "it'"'"'s dir" reset --hard'` (the `'"'"'` idiom) gets no decision. Pre-existing, tracked in #76.
