# Explore #70
## Entry points
- stdin handler (hooks/guard.js:595-605): parses JSON, `dialect = ps` when tool_name is PowerShell (:600), calls maskMentions then `decide(text ?? cmd, dialect === 'ps')` (:602-603).
- decide (hooks/guard.js:255-263): runs the `deny` regex list (:256), then `deleteDeny` inside try/catch that falls back to kind `rm` (:257-259), then gitAsk (:260).
- respond (hooks/guard.js:248-252): writes the hook JSON with permissionDecision.

## Touched code
- dangerTarget (hooks/guard.js:11): regex fragment for a root/home/wildcard target. Alternatives include `\*` and `\.`; the target must be followed by `\s ; & | $` (:11), so `*>` does not match here.
- R (hooks/guard.js:12): builds a case-insensitive RegExp.
- deny[0] rm rule (hooks/guard.js:125): `\brm\s+(flags)\b.*` + dangerTarget. Leading `.*` runs to end of line.
- deny[1] Remove-Item rule (hooks/guard.js:126): `\bRemove-Item\b(?=.*-Recurse)(?=.*-Force).*` + dangerTarget. The `.*` before dangerTarget is the regex the plan's 14 s timing refers to (plan.md:16).
- deny[2] cmd rule (hooks/guard.js:127): `\b(rd|rmdir)\s+/s\b.*\s[A-Za-z]:\\?(\s|$)`. Drive root only, `/s` only, no `-Recurse`.
- DELETE_KINDS (hooks/guard.js:138-142): kind to reason map: rm, rd, ri (ri = Remove-Item).
- TARGETS set (hooks/guard.js:143): `/ /* ~ ~/ $home * . .. $env:userprofile $env:homedrive /c /c/`.
- isBreakChar (hooks/guard.js:145-153): word breaks include whitespace, quotes, `, = ; & | ( ) { } < > \``. `>` is a break (:152), so the `*` of `*>$null` becomes its own word `*`.
- deleteKind (hooks/guard.js:155-161): basename of the word, lowercased, `.exe` stripped; `rm`->rm, `rd`/`rmdir`->rd, `remove-item`->ri. Words longer than 15 chars are not delete words (:157).
- isTarget (hooks/guard.js:163-168): TARGETS membership (`/`-prefixed excluded when noSlash, :166), or a drive letter `X:`, `X:\`, `X:/`.
- markWord (hooks/guard.js:171-195):
  - rm: `--long` prefix match of recursive/force (:173-176); `-xyz` short flags contain r/R and f/F (:177-179); else isTarget (:180).
  - rd: word starting `/` containing an `s` segment marks rec (:183); else isTarget with noSlash (:184). PowerShell `-Recurse` / `-Force` are not recognised for rd, so `rd -Recurse -Force C:\` sets neither rec nor force (:181-184).
  - ri: `-name` prefix match against recurse/force (:185-192), name at most 7 chars; else isTarget (:193).
  - Returns true when rec and target are set and (kind rd or force set) (:194).
- isCleanText (hooks/guard.js:200-216): returns false (unclean) on typographic quotes, backtick, `( ) { } #`, backslash in bash (:208), `<<`, `$'`/`@'`/`@"`, `--%`, `$[`. Unclean text sets `clean=false`, and no run ever closes (:227, :237).
- deleteDeny (hooks/guard.js:218-246): single left-to-right loop over indices. Words are sliced at break chars and passed to onWord (:230-236). Separators (only when clean and outside quotes, :237-240): `;`, `|` not preceded by `>`, newline (non-ps), `&` not adjacent to `<` or `>` (:241-242). On separator: rm and ri runs reset; rd run reset only for non-`;` separators (:243).
- onWord (hooks/guard.js:220-225): a delete word opens a run for its kind (:222); other words are offered to every open run (:223); returns the kind when markWord completes a run.
- Order: regex list first, then the scan. Both see the masked text (hooks/guard.js:602-603).
- gitWordEnd (hooks/guard.js:37-91): git-only word-end scanner used by gitAsk; not used by deleteDeny. Budget and linear-scan logic live in gitAsk (hooks/guard.js:97-115).

## Patterns and conventions
- Rule table: `[R(regex), reason]` entries, deny list at hooks/guard.js:124-131; reason is wrapped as `Blocked by guard hook: ${why}. If you really mean it, run it yourself.` (:256, :259).
- Fail-closed pattern: try/catch around the scan falls back to a deny (hooks/guard.js:258); unclean text stops run closing (:227, :237).
- Regex and scan both cover rm and Remove-Item (:125-126 and :222-223); the cmd `rd /s` rule is regex only (:127) plus the scan's rd kind.
- Timing-test helpers: `timed` at guard.test.js:214-220 (in-process `run`, asserts decision and `ms < 2000`); `timedRun` at guard.test.js:286-290 (spawnSync, `timeout: 10000`); `scanTimed` at guard.test.js:377-382 (spawnSync, `ms < 2000`, used for #20 delete scan rows).
- `send`/`run`/`decisionOf`/`table`: guard.test.js:6-14 (`send` spawns GUARD; `decisionOf` returns 'allow' for empty stdout, else parses permissionDecision).

## Tests
- Runner and command: node:test (`require('node:test')`, guard.test.js:1). No package.json script for the hooks was found in this pass (the only package.json match is roles/release/fixtures); confirm the command before running.
- Layout: hooks/guard.test.js next to hooks/guard.js; `GUARD_SCRIPT` env var overrides the script path (guard.test.js:6).
- Closest example: guard.test.js:214-222 (`timed` 500 KB rows) and guard.test.js:376-392 (`scanTimed` rows for the #20 delete scan: separators inside one quote at :387, Remove-Item -Force with separators at :392).
- Deny/allow tables: guard.test.js:28-65 (deny), 332-341 (deny and allow, incl. `rd /s /q` and `Remove-Item -Recurse -Force .\dist`), 349-364 (cmd rd via Start-Process, `(Remove-Item ...)` and `$(Remove-Item ...)` in PowerShell).

## Essential files
- hooks/guard.js (lines 11-12, 120-263, 595-605)
- hooks/guard.test.js (lines 1-14, 19-24, 28-65, 213-226, 330-392)
- work/70/plan.md (acceptance criteria AC1-AC10)

## Out of scope
- hooks/guard.js:227 and :237: unclean text never closes a run, by design (comment at :197-199); no bug observed.
- hooks/guard.js:243: the rd run survives `;` but not other separators (comment at :137 describes the scan; not reviewed further).
- `del`, `erase`, `ri` are not in deleteKind (hooks/guard.js:155-161), matching plan.md:30.
