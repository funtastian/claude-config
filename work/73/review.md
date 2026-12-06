# Review #73 (round 2)
VERDICT: changes-requested

## Checks
- `node --test hooks/` (all hook tests) → 692 tests, 691 pass, 0 fail, 1 skipped (pre-existing statusline skip)
- `node --check hooks/guard.js` → ok. There is no lint or build config (no package.json, no eslint config).
- BASE guard.test.js run against the HEAD guard → 601 tests, 600 pass, 1 fail: only `find . -name '*.tmp' -delete` (the planned AC3 move). AC10 holds for the existing rows.
- HEAD guard.test.js run against the BASE guard → 16 fail. All 16 are #73 allow rows (11 from round 1, 5 new branch rows), so the regression rows really fail without the fix.
- Hand-written cases (scratchpad r2/cases.js, 102 cases): every round-1 finding row and every plan AC row matches. The mismatches are listed under Findings and Minor.
- Differential fuzz BASE vs HEAD `decide`, 100k generated find/grep/Get-ChildItem pipelines with middle stages, `,` `( )`, `|`+NL, NL+`|`, `;`, `&&`, `${...}` and `#` tails: 0 allow→deny, 202 distinct deny→allow shapes. I read all of them. Apart from the PowerShell leading-pipe forms (Finding 2), each is either a filtered `.` that feeds the delete directly, or a delete in a separate statement (the plan's Assumptions allow both).
- Timing, 500 KB inputs against the new code (in-process, 15 s cap each). Without `[` words: 10 inputs (many `|` stages, many filtered find stages, many `,` or `'('` in a find run, PowerShell NL+`|` chain, `-e` chains, `[ ` as separate words, `[]` pairs). Worst case 232 ms. With one long word of `[` in a find/grep/Get-ChildItem pattern: all 7 inputs time out (> 15 s). See Finding 1.

## Spec
- Round-1 Important 1 (find `,` and `( )`) → fixed. All 7 round-1 forms, plus `','` in quotes, now deny (guard.js:525-528, test rows added).
- Round-1 Important 2 (transform stage between a filtered `.` and the delete) → fixed for `|` and `|`+NL in both shells: `Select-Object -ExpandProperty Directory`, `% Directory`, `Split-Path`, `xargs dirname`, `xargs -n1 dirname | sort -u` all deny. Not fixed for the PowerShell leading-pipe form (Finding 2).
- Round-1 Minor isFilterPattern (`.+`, `[a-z]*`, empty, `-e ''`) → fixed, but the new regex is quadratic (Finding 1). Other match-everything patterns remain (Minor).
- Round-1 Minor bash `${PWD:0:1}` → fixed: `ls / && rm -rf ${PWD:0:1}` and the quoted form deny. PowerShell `${env:HOME}` stays clean (allow row added).
- Round-1 Minor missing branch rows → fixed: rows for `-not`, `-or`, `-iname ... -or`, `--files-with-matches`, `-Include:value`, `-Filter`, `-Filter:value`, `-Inc`.
- AC1-AC3, AC7, AC9 everyday forms → still allowed (all plan rows, plus `find . -type d -name node_modules -prune -exec rm -rf {} +`, `find . -name '*.pyc' -o -name '*.pyo' | xargs rm -f`, `find . -name "*.log" -mtime +7 -delete`, `Get-ChildItem . -Recurse -Filter *.log | Remove-Item -Force`, `Get-ChildItem -Path . -Recurse -Include bin,obj -Directory | Remove-Item -Recurse -Force`, and the filtered Get-ChildItem with `|`+NL or NL+`|` straight into Remove-Item).
- AC4, AC5, AC6, AC8 → met (all listed rows deny).
- AC10 → met for the suite. Not met for the plan's Expected ("commands whose delete reaches ... the whole current folder are still denied"): see Findings 2 and 3.
- Design constraint "the scan must stay linear; 500 KB inputs < 2 s" → broken by Finding 1.

## Findings
- [Critical] hooks/guard.js:325 `isFilterPattern` runs `w.replace(/\[[^\]]*\]|['"]/g, '')`. On a word with many `[` and no `]`, each `[` scans to the end of the word, so the cost is quadratic. The guard reaches it for every find pattern value, every grep pattern or `-e` value, and every Get-ChildItem `-Include`/`-Filter` value. Measured with `find . -name <N x [> -delete`: HEAD 330 ms at 10 KB, 1.4 s at 20 KB, 5.3 s at 40 KB and 21 s at 80 KB. The spawned hook takes 5.3 s at 40 KB. At 500 KB, all 7 inputs (find `-name`, the same pattern quoted, `[a[a...`, grep pattern, grep `-e`, Get-ChildItem `-Include` and `-Include:`) take more than 15 s. BASE handles the same 500 KB inputs in 33-37 ms. This breaks the design constraint (linear scan, 500 KB < 2 s), and a hook that hangs leaves the tool call without a guard decision. → Make the bracket drop linear. Either exclude `[` inside the class (`/\[[^[\]]*\]/g`) or use a single loop: at `[`, `indexOf(']', i)`, and stop dropping once no `]` is left. Add 500 KB timed rows: `find . -name ` + `'['.repeat(KB500)` + ` -delete`, the grep `-e` form, and the Get-ChildItem `-Include` form. (confidence 95)
- [Important] hooks/guard.js:546-551 (pendingDot and the PowerShell newline). The round-1 transform-stage fix does not survive a PowerShell line that starts with `|`. At the newline, the stage is reset and `pendingDot = false`. `held` keeps only `stageReaches(stage)`, which is false for a filtered `.`, so the filtered dot is lost before the next `|`. These commands deny at BASE and are allowed at HEAD:
  - `Get-ChildItem . -Recurse -Include *.tmp` + NL + `| Select-Object -ExpandProperty Directory` + NL + `| Remove-Item -Recurse -Force` (the same with CRLF)
  - `Get-ChildItem . -Recurse -Include *.tmp | Select-Object -ExpandProperty Directory` + NL + `| Remove-Item -Recurse -Force`
  - `Get-ChildItem . -Recurse -Include *.tmp` + NL + `| Select-Object -ExpandProperty Directory | Remove-Item -Recurse -Force`

  The design models the leading `|` as a continuation (PowerShell 7; AC8 row `Get-Item C:\` + NL + `| Remove-Item ...`), and under that model these wipe the current folder, like the round-1 form. On this machine only Windows PowerShell 5.1 is installed, and there a leading `|` is a parse error ("An empty pipe element is not allowed"; checked read-only). So the gap affects PowerShell 7 only. → At a PowerShell newline that ends the statement: fold a pending dot that a non-delete stage has already consumed into `held` (`held ||= pendingDot && !stage.del`). Keep the stage's own filtered dot in a new `heldDot`. At a leading `|` while `nlOpen`, set `pendingDot = heldDot`. Do this instead of running the `pendingDot && !stage.del` check against the empty stage, which would wrongly deny `Get-ChildItem . -Recurse -Include *.tmp` + NL + `| Remove-Item ...`. Clear `heldDot` wherever `held` is cleared. Add deny rows for the three forms above, and keep the allow row for the direct leading-pipe form. (confidence 85)
- [Important] hooks/guard.js:329-337, 451-455 (find pipeline stage). The find stage is judged once, when the stage ends. An output action that comes before the filter prints every entry, because find evaluates left to right. These commands deny at BASE and are allowed at HEAD:
  - `find . -print -name x | xargs rm -rf`
  - `find . -print0 -name x | xargs -0 rm -rf`
  - `find . -ls -name x | xargs rm -rf`
  - `find . -exec echo {} + -name x | xargs rm -rf`

  Checked with GNU find 4.11 in a scratch folder: `find . -print -name x` lists `.`, `./a.tmp`, `./sub` and `./sub/b.tmp`, so the xargs rm wipes the current folder's contents. The design already handles this order for `-delete` (`wipe`, judged at the moment `-delete` is read). The stage needs the same rule. → In markFindWord, when an output action (`-print`, `-print0`, `-printf`, `-fprint`, `-fprint0`, `-fprintf`, `-ls`, `-fls`, `-exec`, `-execdir`, `-ok`, `-okdir`) is read while `dot` is set and `filter` is not, set a sticky mark (for example `out`). Make stageReaches return true for a find stage with `out`. Add deny rows for the forms above and an allow row for `find . -name x -print | xargs rm -rf`. (confidence 85)

## Minor
- hooks/guard.js:325, 433-439 Match-everything grep and regex patterns still count as filters. Each of these denies at BASE and is allowed at HEAD:
  - `grep -rl 'x*' . | xargs rm -rf`
  - `grep -rlE 'foo|' . | xargs rm -rf`
  - `find . -regex '.*x*' -delete`
  - `grep -rl --invert foo . | xargs rm -rf` (`--inv` too: GNU accepts long-option prefixes)
  - `grep -rl -L foo . | xargs rm -rf` (the last of `-l`/`-L` wins)
  - `grep -rl -e '' src . | xargs rm -rf`

  I checked `'x*'` and `--invert` with GNU grep: both list every non-empty file. This is the heuristic limit the design accepted. Consider counting a regex pattern with `*`, `?` or `|` as no filter, and counting `--inv...` prefixes and a later `-L` as fail-closed.
- hooks/guard.js:475 `stage.del` is set for any delete word in a stage, not only the command word. A transform stage that merely contains such a word consumes the pending dot, so `find . -name '*.tmp' | xargs dirname rm | xargs rm -rf` and PowerShell `... -Include *.tmp | Select-Object -ExpandProperty Directory -OutVariable del | Remove-Item -Recurse -Force` are allowed. Contrived, but setting `del` only when the delete word is the stage's command word (or a run's word right after `xargs`) would close it.
- hooks/guard.js:397-401 (relaxed isCleanText: `$(` inside single quotes is literal). A delete path computed inside an inner shell string loses the BASE deny. `find . -name '*.tmp' | xargs -I{} sh -c 'rm -rf $(realpath $(dirname {}))'` is deny at BASE and allow at HEAD, and it wipes the current folder through its absolute path. BASE denied it only because the text was unclean, the same class as round 1's `${PWD:0:1}` note. Computed paths are not judged in general (design.md Out of scope: `$PWD`), so this is a note, not a blocker.

## Knowledge candidates
- pending filtered dot: a filtered `.` counts only for the pipeline stage right after it; if a stage without a delete word comes in between, the dot becomes a pipe target (seen: hooks/guard.js `pendingDot`, round-2 fix)
- PowerShell leading pipe: a line starting with `|` continues the previous pipeline in PowerShell 7 only; Windows PowerShell 5.1 rejects it as "An empty pipe element is not allowed" (seen: guard newline rules, design #73 constraint; checked in 5.1)
- linear delete scan: every delete-scan helper must stay O(1) per character or word; 500 KB inputs must answer in < 2 s (seen: design #73 Constraints; guard.test.js timed rows)

## Out of scope
- none beyond round 1's notes (`rm -rf ${HOME:-/}` and `rm -rf ${PWD:0:1}` on their own are allowed at BASE and at HEAD)
