# Explore #75
## Entry points
- decide(text, ps) (hooks/guard.js:715): runs the `deny` regex list, then deleteDeny (:718, throw maps to deny), then gitAsk; returns ['deny', reason] or null
- deny list (hooks/guard.js:352-357): regex entries; dd rule is entry `ddWritesDevice` at :355
- deleteDeny(text, ps) (hooks/guard.js:583-706): the single word scan for recursive deletes; the only delete decision
- markStageWord(st, w) (hooks/guard.js:548-573): reads grep / find / Get-ChildItem stage words
- stdin entry: `let raw = ''` (hooks/guard.js:1064) reads the hook JSON

## Touched code
- hooks/guard.js:336-350 ddWritesDevice: `dd` word (followed by whitespace, not after an identifier char) arms; `\n`, `\r`, U+2028/2029 disarm (:341); fires on `of=/dev/` while armed (:347). A backslash before a newline is not handled.
- hooks/guard.js:371 TARGETS set: `/ /* ~ ~/ $home * . .. $env:userprofile $env:homedrive /c /c/`. No `$home/`, `$home\`, `~\`, `$env:home`, `$env:userprofile\`, `$env:homedrive\`.
- hooks/guard.js:373-381 isBreakChar: quotes, `, = ; & | ( ) { } < > \``, whitespace are breaks; `\` and `/` are not.
- hooks/guard.js:398-410 isTarget / isDriveRoot: words up to 16 chars in TARGETS, or `X:` `X:\` `X:/` `X:\\` `X:\.` `X:\*` (length <= 5, :407-409). `C:\*.*` is length 6 and fails; `C:/*.*` too.
- hooks/guard.js:419-439 isFilterPattern(w, regex): `[...]` classes dropped (:427-429); `|` and `\|` no-filter in regex (:431-432); `*?.+/\^$` skipped as non-atoms (:433); `(` and `{` are not special-cased, so they count as literal atoms; a class followed by `*`/`?` still counts as an atom (:435-436).
- hooks/guard.js:444-454 markFindWord: expect slot for find patterns (:446), output/negation flags (:449-452).
- hooks/guard.js:548-562 markStageWord grep branch: `takesPat` set only for exact `-e` / `--regexp` (:552); attached `--regexp=...` and `-e...` fall to the cluster loop (:553-556), which reads only l/L/v; `-f`/`--file` are not read, so the next word is tested as pattern (:562).
- hooks/guard.js:550: takesPat consumes the next word; an empty quote produces no word (quotes are breaks, :380), so `-e '' src` consumes `src`.
- hooks/guard.js:621-649 word loop: each word goes to onWord (:631) and markStageWord (:644); pipeOpen/commaOpen cleared per word (:647).
- hooks/guard.js:666-667 sep: `;`, `|` (not after `>`), newline (not in PowerShell comma list), `&`.
- hooks/guard.js:673-682 pipe: single `|` sets pipeTarget from stageReaches (:681); pendingDot (:678-679).
- hooks/guard.js:683-684 and :691: a newline continues only when pipeOpen (after `|`); other separators reach :691 `pipeTarget = false`, so the carry ends at `;` or a newline inside a loop body.
- hooks/guard.js:604-605 rm/ri run takes target from pipeTarget or unclean stage; find run hands target to rm (`-exec rm`).
- hooks/guard.js:626 PowerShell `*>` redirect skip (existing).
- hooks/guard.js:498-532 isCleanText(text, ps, relaxed): unclean text makes no run close; deleteDeny calls it with relaxed=true (:613).
- hooks/guard.js:574-581 stageReaches: hard, or dot not narrowed by filter (kind find/gci/grep).
- hooks/guard.js:458-488 markWord: per-kind recursive/force/target; `rd`/`rdx` cmd switches; PowerShell `-Recurse`/`-Force` prefixes (:478-485).

## Patterns and conventions
- Word-level scan, no regex over unbounded text; bounded reads (deleteKind :388 slices the last 20 chars; isDriveRoot :407 length cap). Design comment block :359-363.
- Fail-closed catch: decide :718 `catch { del = DELETE_KINDS.rm; }`.
- Known-limit rows: hooks/guard.test.js:681-682 (`// AC9: known limit (#75): ...`, `table('allow', [...])`).
- Deny reason text: `Blocked by guard hook: <kind>. If you really mean it, run it yourself.` (decide :719); kinds in DELETE_KINDS (:364-370).
- Stage kinds: stageKindOf (:542-547) maps find, grep/egrep/fgrep, PowerShell get-childitem/gci/ls/dir.

## Tests
- Runner and command: `node --test hooks/` (per work/18/design.md:8; no package.json test script found). Layout: single file hooks/guard.test.js, node:test + node:assert, spawns guard.js via spawnSync (hooks/guard.test.js:1-8). Helpers: `table(expected, commands, toolName)` (:13), `run`/`send` (:7-8), `timed` (:214), `scanTimed` (:378), KB500 (:221). Closest example: loop row hooks/guard.test.js:681-682; grep rows :658-662 and :727-730; PowerShell newline rows :676-680; 500 KB grep timing :708-712.

## Essential files
- hooks/guard.js (:336, :352-371, :398-439, :548-581, :583-706, :715-723)
- hooks/guard.test.js (:681-730 nearest rows; :214-225 and :378-380 timing helpers)
- work/75/plan.md (scope, AC1-AC10)
- work/18/design.md (test runner and original deleteDeny design, :8, :35-74)

## Out of scope
- none
- CONTEXT.md named in the brief does not exist at the worktree root (checked).
