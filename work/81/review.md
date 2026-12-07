# Review #81
VERDICT: changes-requested

## Checks
- `node --test hooks/` → 1303 tests, 1302 pass, 0 fail, 1 skipped
- `node --test roles/ hooks/` → 1418 tests, 1417 pass, 0 fail, 1 skipped
- `node --check hooks/guard.js` → ok. There is no lint or build step (no package.json or eslint config).
- HEAD `hooks/guard.test.js` run against the BASE guard (`GUARD_SCRIPT=<scratch>/base/guard.js`) → 1282 tests, 15 fail. All 15 are new #81 rows: the 2 AC1 rows, 6 AC2 rows, 3 `xargs -I` rows and 4 #81 timing deny rows. No pre-#81 row depends on the change (AC8).
- Differential fuzz, BASE vs HEAD, in-process (`decide(maskMentions(cmd))`). Seeds 7 (200k cases) and 99 (300k cases), Bash and PowerShell, random words plus #81-shaped pipeline templates → **0 loosenings** (no deny→allow, no deny→ask, no ask→allow). Every allow→deny sample I checked has a middle stage whose command word is not a delete command (`dirname`, `grep -v`, `sort`, `Where-Object`, `Select-Object -OutVariable del`, `/usr/bin/xargs`). These are the intended or accepted fail-closed denies.
- From the code: the only change is where `stage.del` is set. The new set condition (`cmdWord && deleteKind(wj)`) is a subset of the old one (any word with `deleteKind(wj)`). `stage.del` is read in only two places (guard.js:922, :931), and both only ever add a target when it is false. So HEAD can only deny more than BASE, never less. This matches the fuzz.
- Everyday commands, still allow on HEAD: `rm -rf build`, `rm -rf node_modules dist .cache`, `for f in build/*; do rm -rf "$f"; done`, `for d in build dist; do …`, `ls build | while read f; do rm -rf "build/$f"; done`, `cat files.txt | while read -r f; …`, `find . -name '*.pyc' | xargs rm -f`, `find . -name x -print0 | xargs -0 -n 50 rm -rf`, `xargs -I {} rm -rf {}`, `xargs -P 4 -n 1`, `git clean -n | cut -c14- | xargs rm -rf`, PowerShell `Get-ChildItem … | Remove-Item`, and `… | ForEach-Object { Remove-Item $_.FullName -Force }` (on one line and across lines).
- 500 KB timing, in-process, HEAD: every adversarial input runs in 42–173 ms (BASE: 57–108 ms). Inputs: `-I ` repeated, a `{` run after `-I`, `-I {}    ` repeated, `--replace= ` repeated, `sudo xargs ` repeated, transform stages repeated, PowerShell `-OutVariable del` stages repeated. All are well under 2 s. The suite's `scanTimed` rows pass.

## Spec
- AC1: both issue forms deny, and the known-limit label is removed → met (guard.js:845-856; guard.test.js:854-856; both rows fail on BASE).
- AC2: the 4 Bash and 2 PowerShell rows deny → met (guard.test.js #81 block; all 6 fail on BASE).
- AC3: the delete command word, with or without `xargs`/`sudo` prefixes, stays allowed → met (allow rows in the #81 block, plus extra rows for middle-stage `xargs rm`, `-0`, `-r`, `-n 1` and `--max-args=1`).
- AC4: the three quoted-rm-run rows deny, labelled `known limit (over-deny): see #81` → met.
- AC5: the `echo "for /" | bash -c 'while …'` row denies and is labelled as an over-deny → met.
- AC6: the two PowerShell-tool `wsl bash -c` for-loop rows allow, labelled `known limit (gap)`. The Bash-tool row stays deny → met.
- AC7: the five real-wipe rows deny → met.
- AC8: every pre-existing row keeps its decision. The only rows that changed are the two AC1 rows → met. The test-file diff touches only guard.test.js:854-856 in the old part. The full suite passes.
- AC9: partial (see Findings).
  - Met: `'sudo '` repeated before `dirname rm` (deny), the PowerShell repeated pair, and the xargs window pairs.
  - Missing: the required allow row `find . -name x | xargs rm -rf; ` repeated was replaced by `xargs rm -f`.
  - The Bash deny row passes for an unrelated reason: "xargs rm stages repeated, ending in a dirname rm" also denies on BASE, because the open `xargs rm` run takes the final `find .` as a target. So the #81 fix is not what makes it deny.
  - The PowerShell deny row ends in `Select-Object -OutVariable del` instead of the exact AC1 form. It still fails on BASE, so it does exercise the fix.
- Scope: nothing was added that the plan did not ask for. The extra tester rows are everyday allows and timing pairs.

## Findings
- [Important] hooks/guard.test.js:1014-1015 (#81 AC9 timing rows). The AC9 row `find . -name x | xargs rm -rf; ` repeated (allow) is missing. It cannot be met in scope: I confirmed `find . -name x | xargs rm -rf; find . -name x | xargs rm -rf` denies on BASE and on HEAD. An `xargs rm` run is not bare, so it never closes at `;`. That is run-closing logic, which the plan marks out of scope. So the deviation is acceptable, but only as a labelled known-limit row, and the test file has no such row. The over-deny is recorded only in implement.md and test.md. The substitute deny row (:1015) also passes on BASE through this same over-deny, which a reader would not guess. → Fix:
  - Add `table('deny', ['find . -name x | xargs rm -rf; find . -name x | xargs rm -rf']); // known limit (over-deny): see #81 — an xargs rm run is not bare and never closes at ;`.
  - Add a one-line comment above :1014-1015. It should say why the rows use `rm -f`, and that the deny ending also denies on BASE through the open run. The new check's 500 KB deny path is covered by the `sudo` and PowerShell rows.

  (confidence 85)

## Minor
- hooks/guard.js:761-772, :853 (`xargsValueWord`). A value token that splits into two words still lets the second word count as the command word. Example: `find . -name x | xargs -E a=rm dirname | xargs rm -rf` and `xargs -I '{} rm' dirname '{} rm' | …` are allowed. In both, the real command is `dirname`. BASE allows both too, and the spellings are contrived. To close it, skip every word up to the end of the value token, not just one word.
- hooks/guard.test.js:1018 The PowerShell timing deny row ends in `Select-Object -OutVariable del` rather than the AC1 form (`-ExpandProperty Directory -OutVariable del`). It still exercises the fix (it fails on BASE).

## Knowledge candidates
- xargs window: after a command word `xargs`, its options, their values and prefix words come before the real command word. Only that real command word can make the stage a delete stage (seen: hooks/guard.js:845-856).
- Value-word rule: an xargs value option skips the next word only when its value token holds a non-break character. So `-I {}`, `-I{}` and `-I '{}'` skip nothing (seen: hooks/guard.js `xargsValueWord`, design.md).
- Monotone-change check: a delete-scan change that only narrows when `stage.del` is set can only deny more. This can be confirmed by running a differential fuzz of BASE against HEAD (seen: this review).

## Out of scope
- An `xargs rm` (or any non-bare) rm run never closes at `;`, so a later `.` becomes its target. For example, `find . -name x | xargs rm -rf; echo .` denies. This is pre-existing (BASE), in hooks/guard.js deleteDeny run closing (:943).
- A middle stage whose command word is `find` still counts as a delete stage: `find . -name x | xargs -I{} find {} -maxdepth 0 -printf '%h ' | xargs rm -rf` is allowed. This is pre-existing and listed in the plan and design.
- `find . -name x | xargs -d '\n' rm -rf` denies on BASE and on HEAD (an everyday form that over-denies). This is pre-existing and not caused by #81.
