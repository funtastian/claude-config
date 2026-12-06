# Review #75
VERDICT: changes-requested

## Checks
- `node --test hooks/` (HEAD suite, HEAD guard) → 887 tests, 886 pass, 0 fail, 1 skipped (pre-existing skip), 74.7 s
- BASE suite (`git show BASE:hooks/guard.test.js`) with `GUARD_SCRIPT=<HEAD hooks/guard.js>` → 808 tests, 807 pass, 1 fail: only the #73 loop-body known-limit allow row, which AC1 flips on purpose. No other BASE allow or deny row changes decision.
- HEAD suite with `GUARD_SCRIPT=<BASE guard.js>` → every new #75 deny row fails on BASE (dd x4, loop x3 plus the flipped row, PS home/env/drive x13, Bash `$HOME/` x2, grep AC7 x4, AC8 x6) and so does the dd timing row. `rm -rf ${HOME}/` already denied on BASE, as design.md expects. The regression rows are real.
- Focus probes, BASE → HEAD, from the scratchpad probe script: `find . -name x -delete` allow → allow; `grep -rl foo . | xargs rm -rf` allow → allow; PS `Get-ChildItem . -Include *.tmp | Remove-Item` allow → allow; PS `Get-ChildItem . -Recurse -Include *.tmp | Remove-Item -Recurse -Force` allow → allow.
- 500 KB timing probes on HEAD: all under 260 ms. Inputs covered `${HOME}` followed by 500 KB of backslashes, repeated `${HOME}\` statements, 500 KB of quoted `(`, repeated `-e`, `-e` plus blank runs, nested `while ... do` x40K, a run of dd backslash continuations, a run of `done;`, repeated `[a]*` and home words repeated. Every new reader is linear.
- No lint or build is configured (no package.json).

## Spec
- AC1 loop body deny, plus the #73 row flipped with a note → met (guard.js:676-681, :736, :630; guard.test.js:681-682 and the #75 block). The carry still ends early when a nested loop opens right after `do` or `then` (see Findings).
- AC2 filtered `.` and `echo build` stay allowed → met (#75 block allow rows; probe confirms)
- AC3 dd continuation deny (LF, CRLF, chained) → met (guard.js:341-342; 4 rows that fail on BASE)
- AC4 dd allow rows → met
- AC5 home with a trailing separator, `$env:HOME`, `C:\*.*` deny → met (guard.js:373-375, :402-417, :656-662)
- AC6 subfolder allow rows → met (rows pass; the existing `Set-Location ${env:HOME}` row still allows)
- AC7 regex no-filter patterns → met (guard.js:436-441, :701-702)
- AC8 listed grep forms → met (guard.js:565-569, :599-606, :685-686). The plan's scope line "a pattern attached to its option (`-e...`) is read as the pattern; a pattern file (`-f`) means no filter" is only partly met (see Findings).
- AC9 stage.del known-limit rows → partial. Both rows exist and allow, but they say "see the stage.del follow-up issue" and give no number. AC9 asks that each row "points to the follow-up issue", and that issue (#81) now exists.
- AC10 full suite passes, no BASE row changes except the loop row, 500 KB rows for each new check → met
- Scope creep: none that matters. `$env:USERPROFILE/`, `$env:HOMEDRIVE/` and repeated trailing separators are now targets, although design.md listed them as out of scope. That only fails closed, in line with the plan's widening assumption.

## Findings
- [Important] hooks/guard.js:676-681. Loop carry ends at an inner `done` when the inner loop opens right after `do` or `then`. Depth only grows for `while`/`until`/`for`/`select` at command position, and the word after `do`/`then` is not at command position, so the inner `done` brings `loopDepth` to 0 and the later rm loses the target. Verified on HEAD as allowed: `find / -name x | while read f; do for g in a b; do echo; done; rm -rf "$f"; done`, `find / -name x | while read f; do while read g; do :; done < x; rm -rf "$f"; done`, and `... do if true; then for g in a; do :; done; fi; rm -rf "$f"; done`. The same commands deny when the inner loop follows `;` (`do echo; for ...`) or starts its own line. The plan requires "every delete in the loop body (up to `done`)", and implement.md claims nested depth works. → Count `do` (+1) and `done` (-1) instead of the loop words: every `do` sits at command position right after a separator, which is what design.md task 1 specified. Activate the loop at :736 so that the outer `do` brings the depth to 1, and end the carry when a `done` brings it back to 0. Add deny rows for the three commands above. (confidence 85)
- [Important] hooks/guard.js:567-570. An attached grep value inside a short-option cluster is still not read; only the last character of the cluster is checked. `grep -rl -fpats foo . | xargs rm -rf` (attached pattern file) and `grep -rl -ex* foo . | xargs rm -rf` (attached match-everything pattern) are both allowed on HEAD, as on BASE: the next operand `foo` is taken as the pattern. This is the symptom the issue names ("A pattern attached to its option is not read as the pattern"). The plan's scope says attached `-e...` values are read and `-f` means no filter, and design.md task 8 spells out the fix. → In the cluster loop, stop at the first `e` or `f`. For `f`, set `st.all = true`. For `e`, if the rest of the word is empty set `st.takesPat`; if `!isFilterPattern(rest, true)` set `st.all`; never set `st.pattern` from the rest. That also stops the letters of an attached pattern (`-elx`) from being read as `-l`/`-v`. Add deny rows for the two commands above and keep `grep -rl -efoo . | xargs rm -rf` denying. (confidence 85)
- [Important] hooks/guard.test.js:764-766. The AC9 known-limit rows name no issue: "see the stage.del follow-up issue". AC9 requires each row to point to the follow-up issue, and design.md task 10 gives the comment text with `#81`. → Replace both trailing comments, and the block comment at :764, with a reference to #81. (confidence 90)

## Minor
- hooks/guard.js:405-407. In Bash, a home word followed by an escaped space is now a target: `rm -rf $HOME\ Documents` and `rm -rf ~\ x` changed from allow to deny, although they name a sibling path, not home. This fails closed and is rare.
- hooks/guard.js:403. With the 24-character cap, `$env:USERPROFILE` followed by 9 or more backslashes is no longer a target (8 deny, 9 allow). This is contrived. Because the strip loop is already bounded, the cap could cover the stripped word instead.
- `find . -name '*.bak' | sort | while read f; do rm -rf "$f"; done` changed from allow to deny. This matches the existing #73 rule (`find . -name '*.bak' | sort | xargs rm -rf` already denies on BASE), so it is consistent, but it is a new deny for a plausible command.
- hooks/guard.test.js #75 block. No row covers a nested loop in the body, although implement.md lists "nested depth" as a verified behavior (see the first finding).

## Knowledge candidates
- GUARD_SCRIPT: environment variable that points the guard test suite at another guard.js, for example to run new rows against BASE (seen: hooks/guard.test.js:6)
- HOME_WORDS: home spellings (`~`, `$home`, `$env:userprofile`, `$env:homedrive`, `$env:home`) that stay targets with any number of trailing `\` or `/` (seen: hooks/guard.js:375, isTarget)
- loop carry (`loopDepth`): a `while` stage fed by a pipe that carries a target gives that target to every rm/Remove-Item until its `done`; Bash clean text only (seen: hooks/guard.js:618, :736)

## Out of scope
- none new. The stage.del forms (#81), and the globs under home, root and the current folder, root loops, cmd `del /s C:\*.*` and `$env:SystemDrive` (#82), are already filed. Piped `until`/`select` loops (for example `find / -print | until false; do rm -rf x; done`, allowed) are excluded by plan Assumptions.
