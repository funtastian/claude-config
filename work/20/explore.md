# Explore #20
## Entry points
- stdin handler (hooks/guard.js:476-486): parses JSON, `tool_input.command`, dialect `ps` if tool_name is PowerShell; calls maskMentions in try (483), then decide(text ?? cmd, ps) (484), prints via respond (485)
- decide (hooks/guard.js:139-144): runs the `deny` regex list first, then gitAsk; returns [decision, reason]
- respond (hooks/guard.js:132-136): writes hookSpecificOutput JSON
- no segment splitter exists for deny matching: deny regexes are unanchored `R(...)` tests over the whole text (guard.js:124-129)

## Touched code
- dangerTarget (hooks/guard.js:10): `(\s|=|^)("|')?(/|~|~/|\$HOME|\$env:USERPROFILE|\$env:HOMEDRIVE|\*|\.|\.\.|[A-Za-z]:\\?|[A-Za-z]:/|/c/?|/\*)("|')?(\s|;|&|\||$)`; the trailing class has no `)`, so `(rm -rf /)` is not matched
- deny[0] (guard.js:124): rm recursive+force. Flag alternatives are only `-[a-zA-Z]*r[a-zA-Z]*f`, `-[a-zA-Z]*f[a-zA-Z]*r`, `-r\s+-f`, `-f\s+-r`, `--recursive\s+--force`, `--force\s+--recursive`, then `\b` and `.*` + dangerTarget. Requires `\brm\s+` (so `"rm"` and `$(rm` with no space after rm are not matched by `\s+` after `rm` when quoted; `--no-preserve-root` sits between rm and the flags and is not in the alternatives)
- deny[1] (guard.js:125): Remove-Item with lookaheads -Recurse and -Force, then dangerTarget
- deny[2] (guard.js:126): `\b(rd|rmdir)\s+/s\b.*\s[A-Za-z]:\\?(\s|$)` (no `/q` ordering constraint, no quote handling, no Start-Process handling)
- deny[3..5] (guard.js:127-129): format / Format-Volume / Clear-Disk / Initialize-Disk / diskpart; mkfs and `dd ... of=/dev/`; fork bomb
- gitRules and gitAsk (guard.js:23-31, 93-121): ask-only, scans words after `git` with gitWordEnd; not part of the delete forms
- gitWordEnd (guard.js:36-90): linear word end scanner, dialect-aware (ps flag: backtick escape, `(` grouping); reads `"..."`, `'...'`, `$( )`, PowerShell `( )` as opaque
- maskMentions / maskBash / maskPowerShell (guard.js:175-177, 179-473): mask quoted args and heredocs only when every command is a text command (isTextCommand, guard.js:157-172); any `(` at top level bails (maskBash guard.js:281; maskPowerShell guard.js:404); bail means the raw text is judged
- list / endSeg in maskBash (guard.js:186-205): splits commands on separators; used only for masking, not for deny
- isTextCommand (guard.js:157-172): echo, cat, grep, findstr, printf, rg, git commit, gh issue/pr create|edit|comment; PowerShell write-output, write-host, select-string

## Patterns and conventions
- deny list is checked before ask list; deny reason text `Blocked by guard hook: <why>. If you really mean it, run it yourself.` (guard.js:140); ask reason `Guard hook: <why>.` (guard.js:142)
- regexes built with `R()` = case-insensitive RegExp (guard.js:11); gitRules use sticky `y` flag (guard.js:24-30)
- masking fails closed: exception in maskMentions sets text null and the raw command is judged (guard.js:483)
- existing rm/rd deny tests already include `cmd /c rd /s /q C:\\` (guard.test.js:34) and `sh -c "rm -rf /"` (guard.test.js:44), so quoted/wrapped forms are matched only where the raw text contains the pattern unbroken
- long-input timing tests: timed() helper (guard.test.js:214-222) with 500 KB input and a 2 s limit

## Tests
- Runner and command: `node --test` (node:test + node:assert, no package.json inspected). Layout: hooks/guard.test.js, single file, spawns guard.js as a child process. Closest example: hooks/guard.test.js:36-40 (PowerShell deny table `Remove-Item -Recurse -Force C:\\`)
- Helpers (guard.test.js): GUARD path from env GUARD_SCRIPT or __dirname/guard.js (line 6); send (7); run(command, toolName='Bash') (8); decisionOf returns 'allow' for status 0 + empty stdout, else permissionDecision (9-12); table(expected, commands, toolName) makes one `test()` per command (13-15); NL (16); timed (214-222); KB500 (221); reasonOf (228); sameAsk (229-); timedRun (286, git timing)
- Existing deny tables: guard.test.js:24, 27-35 (bash), 36-40 (PowerShell), 43-51, 52-56 (PowerShell), 59-63, 64-66 (PowerShell); ask table 69-73; allow table 77-81; exact deny reason test 87-90
- Note: no test in guard.test.js uses the `Start-Process` form or the `"rm"`/`(rm` forms yet (grep for these strings in the file to confirm before edit)

## Essential files
- hooks/guard.js (deny list 123-130, decide 139-144, main 476-486, masking 146-473)
- hooks/guard.test.js (helpers 6-16, deny tables 24-66, timed 214-222)
- work/20/plan.md (AC1-AC10)
- hooks/guard.test.js is the only guard test file; hooks/remove-replaced.test.js and hooks/session-context.test.js exist but are unrelated by name (not read)
- hooks/session-context.js and hooks/prompt-check.js not read (not on the guard path)

## Out of scope
- hooks/guard.js:10 dangerTarget ends at `(\s|;|&|\||$)`, so `)` after a target is not a boundary; noticed while mapping, not analysed further (none fixed)
- hooks/guard.js:125 Remove-Item lookaheads `(?=.*-Recurse)(?=.*-Force)` are unanchored and the `.*` in front of dangerTarget is not bounded to a segment (behaviour observed in code only)
- hooks/guard.js:118-121 gitAsk `budget` and gitRules `.*` (guard.js:24-25) are not charged (comment at guard.js:17); not investigated further
