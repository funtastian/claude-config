# Explore #73
## Entry points
- guard main decide (hooks/guard.js:352): entry for a PreToolUse command; calls deleteDeny and the git/ask rules.
- respond (hooks/guard.js:345): writes the permissionDecision JSON to stdout.
- deleteDeny (hooks/guard.js:263): the recursive delete scan; the only place the delete decision for #73 is made.
- maskBash / maskPowerShell (hooks/guard.js:395, :586): mask quoted/inner text before scanning; isTextCommand (hooks/guard.js:373) lists echo/cat/grep/findstr as text commands.

## Touched code
- hooks/guard.js:149-154: scan header comment and DELETE_KINDS (rm, rd, ri, find run kinds).
- hooks/guard.js:161 TARGETS: roots and home spellings (/, /*, ~, $home, *, ., .., $env:userprofile, /c ...). isTarget (:188) and isDriveRoot (:196) classify words; `.` is a TARGET, so a filtered find/grep/Get-ChildItem `.` is judged like any other target. No code names filter flags (-name, -include, -filter) or grep; grep for those found none in guard.js.
- hooks/guard.js:173-186: DELETE_NAMES and deleteKind (word to run kind).
- hooks/guard.js:206-235 markWord: per-kind marks; find run closes when -delete and a target are both seen (:221-224); rm/ri/rd close when rec and target (and force for rm/ri, :234).
- hooks/guard.js:240-256 isCleanText: returns false (unclean) on backtick, ( ) { } #, backslash (bash), << , $[ , typographic quotes (0x2018-0x201e), unterminated quote. Unclean text is scanned with no run closing (:278, :287).
- hooks/guard.js:263-343 deleteDeny: the loop. Pipeline carry at :278-279 (pipeTarget, or stageTarget when unclean). Pipe stage handoff at :328. Newline handling at :324 (`c === '\n' && !ps` ends a segment in bash only), pipeOpen and PowerShell `&` at :329, cmd rd crossing at :334-338.
- hooks/guard.js:300-306: PowerShell `*>` redirect exception and `${HOME}` word handling.
- hooks/guard.test.js:6-16: GUARD path, send/run helpers, table(expected, commands, toolName) helper.
- hooks/guard.test.js:377-378: scanTimed helper (delete scan timing rows).
- hooks/guard.test.js:467-484: #72 delete-scan block; row 469 holds `find . -name '*.tmp' -delete` as deny (AC3 row to flip, with note); rows 470 and 476-479 are the allow rows; 472-475 and 481-484 are deny rows.

## Patterns and conventions
- Test table helper `table(expected, commands, toolName)`: guard.test.js:13; blocks grouped under `// ==== #NN ... ====` headers, e.g. guard.test.js:467.
- Per-AC comments above rows: `// AC1, AC3: find -delete` (guard.test.js:468), `// AC4: ...` (guard.test.js:480).
- PowerShell dash variants (en/em dash, horizontal bar) handled via isPsDash (guard.js:203).
- Known-limit pattern: none found in guard.test.js yet (grep for "known limit" in the test file returned no match).
- Fail-closed convention: unclean text never closes a run (guard.js:237-239).

## Tests
- Runner and command: node:test (`node --test`), file-level; command not found in a package.json (not searched further). Layout: hooks/guard.test.js next to hooks/guard.js; GUARD_SCRIPT env overrides the target path (guard.test.js:6).
- Closest example: hooks/guard.test.js:467-470 (#72 find block, deny/allow table rows).
- Timing rows: hooks/guard.test.js:377 (scanTimed, 500 KB input within 2 s).

## Essential files
- work/73/plan.md (acceptance criteria AC1-AC10, answers Q1/Q2)
- work/73/issue.md (issue spec)
- hooks/guard.js (lines 149-343 delete scan, 240-256 isCleanText, 345-367 respond/decide)
- hooks/guard.test.js (lines 1-16 helpers, 377-378 timing, 467-484 delete-scan rows)

## Out of scope
- none
