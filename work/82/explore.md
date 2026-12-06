# Explore #82
## Entry points
- main decision (hooks/guard.js:823): `decide(text, ps)` runs a deny regex list, then the word-scan delete check
- delete scan (hooks/guard.js:670): `deleteDeny(text, ps)` reads the text once as words; returns deny reason or null
- dispatch (hooks/guard.js:2-9): PreToolUse hook for Bash and PowerShell; header comment describes the delete scan
- deny reason wording (hooks/guard.js:419-425): `DELETE_KINDS` (rm, rd, rdx, ri, find)

## Touched code
- hooks/guard.js:426 `TARGETS` set: `/ /* ~ ~/ $home * . .. $env:userprofile $env:homedrive $env:home /c /c/`. No `$env:SystemDrive`, no `~/*`, `./*`, `/.*`, `$HOME/*`
- hooks/guard.js:428 `HOME_WORDS`: home spellings that stay target with trailing separators
- hooks/guard.js:440 `DELETE_NAMES`: `del` and `erase` map to kind `ri` (not `rd`); `rd`/`rmdir` map to `rd`
- hooks/guard.js:441 `deleteKind(w)`: word-end match of a delete name; returns kind or null
- hooks/guard.js:455 `isTarget(w, noSlash)`: strips trailing `\` `/` (cap 24 chars), HOME_WORDS, TARGETS, then `isDriveRoot`
- hooks/guard.js:468 `isDriveRoot(w)`: `X:`, `X:\`, `X:\.`, `X:\*`, `X:\*.*` only (length <= 7)
- hooks/guard.js:481 `isFilterPattern(w, regex)`: needs a literal char; `*`, `.*`, `./*` are not filters; bracket classes dropped first
- hooks/guard.js:511 `markFindWord` and :522 `findReaches`: find-run state (filter, dot, hard, out)
- hooks/guard.js:525 `markWord(kind, run, w)`: per-kind classification; returns true when a run completes
  - rm (527-535): `--recursive`/`--force` long options; `-` short letters with r/R and f/F; else `isTarget(w,false)`
  - rd (536-539): cmd `/s` switch sets rec (line 538); else `isTarget(w,true)`
  - find (540-544): `-delete` sets del; wipe if out or dot-unfiltered
  - PowerShell dash (545-552): `-Recurse` / `-Force` by prefix (name up to 7 chars); this branch is also what `ri` uses
  - completion (554): `run.rec && run.target && (kind === 'rd' || run.force)`. So an `ri` run (incl. `del`, `erase`) needs `-`/PS-dash force; `/s` alone does not set rec for `ri`
- hooks/guard.js:680-681, 693, 742-743, 797-798: `loopDepth` / `loopArmed`: only `while` loops are tracked (`lw === 'while'` at 740). No `for` word handling found. `do`/`done` counted only for piped while loops
- hooks/guard.js:565 `isCleanText(text, ps, relaxed)`: decides whether text is modelled; unclean text is scanned as a whole (fails closed)
- hooks/guard.js:601-602 `PREFIX_WORDS` (sudo, env, command, git, ...)
- hooks/guard.js:2-9 header comment (documents the delete scan contract)

## Patterns and conventions
- Word-scan, no regex for targets: delete scan is a left-to-right word stream (hooks/guard.js:417-418); tiny regexes only on bounded strings
- Linear-time rule: timing tests at 500 KB (guard.test.js:214 `timed`, :378 `scanTimed`, :528/:610/:736 `rep`/`KB500` repeats)
- Issue-tagged test sections: `#75`, `#76`, `#78` blocks in guard.test.js (around :528, :612, :739)
- Known-limit rows tagged with follow-up issue (per CONTEXT note in plan, #81) are not located yet

## Tests
- Runner and command: node:test (`require('node:test')`, guard.test.js:1). Command not found in repo config (no package.json checked): run as `node --test hooks/guard.test.js` (inferred). Layout: single file hooks/guard.test.js. Spawns guard.js as child process per row (guard.test.js:7-8)
- Row helpers: `decisionOf` (:9), `table(expected, commands, toolName)` (:13-15) makes one test per command; `run(command, toolName)` (:8)
- AC1 comment and first rows: guard.test.js:18-28 (deny `rm -rf /`, `rm -rf .`, `rd /s /q C:\`)
- PowerShell deny rows example: guard.test.js:365 (`Remove-Item -Recurse -Force C:\`, `$(Remove-Item -Recurse -Force ~)`)
- Closest example for a new deny row: guard.test.js:24-28 (`table('deny', [...])`)

## Essential files
- hooks/guard.js:417-554 (targets, isTarget, isDriveRoot, markWord)
- hooks/guard.js:670-815 (deleteDeny loop, pipeline and while-loop carry)
- hooks/guard.js:565-600 (isCleanText and text model)
- hooks/guard.js:823-835 (decide)
- hooks/guard.test.js:1-30 (helpers and first AC table)
- hooks/guard.test.js:214-230 and :378-390 (timing helpers)
- work/82/issue.md and work/82/plan.md (acceptance criteria AC1-AC10)

## Out of scope
- hooks/guard.js:440: `del`/`erase` mapped to kind `ri`, so cmd `/s` never sets rec for them (see Touched code). Noted as a fact; relevant to plan's cmd `del /s` item, not a bug fix
- CONTEXT.md is absent in the worktree (checked: no file at worktree root)
