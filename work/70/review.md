# Review #70
VERDICT: changes-requested

## Checks
- `node --test hooks/guard.test.js` (HEAD) → 420 pass, 0 fail
- `node --test hooks/remove-replaced.test.js` → 7/7 pass; `hooks/session-context.test.js` → 4/4 pass; `hooks/statusline.test.js` → 9 pass, 0 fail (10 tests)
- `GUARD_SCRIPT=<BASE guard.js> node --test hooks/guard.test.js` → 19 fail, 401 pass. Every new #70 row that should change (AC1/AC2 timing ~10 s, AC3, AC4, AC6, AC8) fails on BASE, so the regression rows are real.
- Base-vs-head differential fuzz (scratch harness loads both guard.js copies in-process): 200 000 random rm / Remove-Item / cmd rd / PS rd commands built from prefixes, quoting, flag forms, redirects (`2>&1`, `>|`, `*>`, `&>`), separators and targets. 20 416 unique BASE-deny/HEAD-allow cases. Every one falls into one of three classes: (a) target after `;`/`&&`/`||`/`|`/`&`/newline (intended by S2), (b) PowerShell `*>`, which is intended when unquoted and a regression when quoted (F1), (c) variable or alias indirection (F2). F3 came from targeted probes.
- 500 KB hostile timing, end to end via spawnSync on the HEAD guard, 40 shapes: repeated rm/Remove-Item/cmd rd/PS rd/rmdir with and without a root tail, separators `; & |`, crossed rd runs, bare delete words, flag-only lines, unclean text, unbalanced quotes, 500 KB switch word, huge word ending in `/rm`, `*>` runs → worst 151 ms (limit 2 s).
- Lint/build: none in the project.

## Spec
- S1 / AC1, AC2 (every delete rule < 2 s on 500 KB) → met (guard.test.js scanTimed rows; my 40 shapes, worst 151 ms)
- S2 / AC3, AC4 (separators close rm/Remove-Item runs) → met (guard.js:255-262; table rows)
- AC5 (fail closed on split deletes / quoted separators) → met
- S3 / AC6, AC7 (`*>` not a target in PowerShell) → met for the listed rows, but too broad: the exemption also fires inside quotes (F1)
- S4 / AC8, AC9 (PS rd/rmdir alias) → met (guard.js:229; table rows)
- S5 / AC10 ("Every existing deny ... keeps holding; the only decisions that change are the false positives listed above") → wrong. The listed false positives now allow and the suite is green, but these real BASE denies now allow: F1, F2, F3.

## Findings
- [Critical] hooks/guard.js:244 The `*>` exemption ignores quoting. In the PowerShell tool, a quoted inner bash command keeps `*` as a glob. HEAD allows all three of `bash -c 'rm -rf *>/dev/null'`, `bash -c "rm -rf *>/dev/null"` and `wsl sh -c 'rm -rf *>/dev/null'`; BASE denies them (wildcard target). → Only skip the `*` when it is in clean text and outside quotes: `const redirect = ps && clean && quote === null && w === '*' && ...`. I checked this in a scratch copy: the suite stays 420/0, the three probes deny, and `Remove-Item -Recurse -Force .\dist *>$null` still allows. Add the quoted `bash -c` rows as deny tests. (confidence 90)
- [Critical] hooks/guard.js:255-256 Separators now close rm/ri runs even when the delete word is only stored and runs after the separator through a variable or alias. BASE denied these (the removed regex crossed separators); HEAD allows them, and each really deletes the target: `R='rm -rf'; $R /` and `R="rm -rf"; $R ~` (Bash); `$r = 'Remove-Item'; & $r -Recurse -Force C:\` and `Set-Alias x Remove-Item; x -Recurse -Force C:\` (PowerShell). plan.md Assumptions say that text the guard cannot model (substitutions) is judged as a whole, so this also breaks S5. → Keep a run open across separators (fail closed) when its delete word was quoted, came right after `=`, or followed an alias-defining command (`alias`, `Set-Alias`, `New-Alias`, `sal`, `nal`). Add these four rows as deny tests. AC3/AC4/AC5 are unaffected, because their delete words are bare. (confidence 90)
- [Important] hooks/guard.js:188 Removing the cmd regex (old deny[2], `\b(rd|rmdir)\s+/s\b`) exposed the scan's 16-character cap on the switch word. `rd /s/q/s/q/s/q/s/q/s C:\` (switch word longer than 16 characters) is denied by BASE and allowed by HEAD, in Bash and as `cmd /c ...` from PowerShell. cmd accepts that switch word: in the scratchpad, `cmd /c "rd /s/q/s/q/s/q/s/q/s victim"` deleted a non-empty test directory. → Drop the `w.length <= 16` guard for the rd switch check. The split is linear and each word is read once, so S1 still holds. Or test the first segment as the regex did (`/s` followed by `/` or end of word). Add a deny row for a switch word longer than 16 characters. (confidence 85)

## Minor
- hooks/guard.js:133 The scan comment says "No regex runs in the loop", but `deleteKind` (:162) and `markWord` for `rdx` (:176) now run small regexes per word. They are O(1) on bounded strings, but the comment is now inaccurate.
- hooks/guard.test.js:396-397 The AC1 and AC2 harmless Remove-Item timing rows are the same test run twice. Each costs a 500 KB spawn.
- hooks/guard.test.js:410,434-435 `const RM` and the rm AC2 timing rows sit after the task 5 section instead of under task 2.
- work/70/design.md assumptions: two further decision changes are harmless but go beyond the S5 list. `rd /s /q x` NL `C:` now allows, and `x --rm -rf /` now allows. Neither is pinned by a test.

## Knowledge candidates
- Crossed rd run (`rdx`): a cmd `rd /s` run that has passed `&` or `|`; it completes only on a drive root `X:` / `X:\` and clears at a Bash newline (seen: hooks/guard.js:176, :255-262)
- Clean text: text whose separators the scan trusts. Escapes, grouping, substitution, comments, heredocs, here-strings and unbalanced quotes make it unclean, and then no run closes (seen: hooks/guard.js:202-221)
- Redirect all streams: PowerShell `*>`, `*>>`, `*>&1`; the `*` is an operator, not a path (seen: issue #70 item 3)
- Rule "every BASE deny must still deny": for guard changes, any deny-to-allow change outside the listed false positives is a regression (seen: plan.md S5)

## Out of scope
- PowerShell accepts en-dash/em-dash parameter prefixes. `Remove-Item –Recurse –Force C:\` is allowed by BASE and HEAD (scan and old regex both need an ASCII `-`), hooks/guard.js:190.
- `${HOME}` is not in TARGETS: `rm -rf ${HOME}` (Bash) and `Remove-Item -Recurse -Force ${HOME}` (PowerShell) are allowed by BASE and HEAD, hooks/guard.js:140.
- Pipeline input is not seen: `Get-ChildItem C:\ | Remove-Item -Recurse -Force` is allowed by BASE and HEAD.
- `R=rm; $R -rf /` and `$c = 'rm'; & $c -r -fo C:\` are allowed by BASE and HEAD (no literal delete word next to the flags).
- cmd `rd /s /q C:\\`, `C:\.` and `C:\*` are allowed by BASE and HEAD (isTarget only knows `X:`/`X:\`/`X:/`).
- Remove-Item aliases `ri`, `del`, `erase` (already listed in plan.md), and the quadratic `dd` regex (hooks/guard.js:125, already listed in design.md).
