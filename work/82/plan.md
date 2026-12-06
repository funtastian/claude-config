# Plan #82: Guard: glob children of home, root and current folder, and loop deletes, still allowed

## Reproduction
1. Send the guard hook a Bash tool call `rm -rf ~/*` (or `rm -rf $HOME/*`, `rm -rf ./*`, `for f in /*; do rm -rf "$f"; done`, `cmd /c del /s /q C:\*.*`).
2. Send it a PowerShell tool call `Remove-Item -Recurse -Force ~/*` (or `Remove-Item -Recurse -Force $env:SystemDrive\`).
3. Read the decision.

## Expected
Each call is denied, the same as `rm -rf ~`, `rm -rf .`, `rm -rf /*` and `rd /s /q C:\`, which are denied today. Each one empties the whole home folder, the current folder, the root or a drive.

## Actual
The guard returns no decision, so each call is allowed. The delete scan has no target spelling for "all children of home or of the current folder" (`~/*`, `$HOME/*`, `./*`, `~/.*`), for `$env:SystemDrive`, or for a for-loop list. It also does not treat cmd's `del /s` as a recursive delete.

## Scope
- Children globs are delete targets. A base folder is `/`, `~`, `$HOME`, `${HOME}`, `$env:USERPROFILE`, `$env:HOME`, `$env:HOMEDRIVE`, `$env:SystemDrive`, `.` or a drive root. A children glob is the base, then `/` or `\`, then a wildcard-only last part (see Assumptions). Bare wildcard-only words (children of `.`) are targets too.
- `$env:SystemDrive` (any letter case, also `${env:SystemDrive}`, with or without trailing separators) is a target, like `$env:HOMEDRIVE`.
- A Bash for-loop is denied when its word list holds a delete target and its body (between `do` and the matching `done`) holds a recursive force rm.
- cmd `del` / `erase` with `/s` and a drive-root target is denied, with or without `/q`.
- Subfolder globs stay allowed.
- Every current test row keeps its decision.
- The delete scan stays linear: 500 KB timing rows for each new check.

## Out of scope
- Git ask rules (#84 changes them in parallel).
- Known limits already filed as #81.
- PowerShell `foreach` / `ForEach-Object` loops (with a root or home list they are already denied, because the scan treats the whole text as one command).
- C-style `for ((...))` loops, `select` loops, and find or other non-rm deletes inside a for-loop body.
- cmd `%VAR%` spellings and the other gaps listed under Findings.

## Findings
- `../*` is not a target, while `rm -rf ..` is denied: it empties the parent folder.
- Git Bash `/c/*` is not a target, while `/c` and `/c/` are: it empties drive C from Git Bash.
- cmd `%USERPROFILE%`, `%HOMEDRIVE%` and `%SystemDrive%` are not targets (for example `rd /s /q %USERPROFILE%`): these are cmd spellings of home and the system drive.
- `rm -rf */` and `rm -rf ~/*/` (all child folders, written with a trailing separator) are not targets: same reach as `rm -rf *`, minus loose files.
- cmd `del /s /q *` and `del /s /q .` in the current folder are allowed, while `rm -rf *` is denied: they delete every file under the current folder.

## Acceptance criteria
- **AC1** (regression) Given the guard hook, when it judges each issue form, then each is denied. The forms are Bash `rm -rf ~/*`, `rm -rf $HOME/*`, `rm -rf ./*`, `for f in /*; do rm -rf "$f"; done`, `cmd /c del /s /q C:\*.*`, and PowerShell `Remove-Item -Recurse -Force ~/*`, `Remove-Item -Recurse -Force $env:SystemDrive\`, plus `cmd /c del /s /q C:\*.*` in the PowerShell tool too. Each has a deny test row.
- **AC2** Given the guard hook, when it judges a recursive force delete of other home children-glob spellings, then each is denied. The spellings are Bash `rm -rf ~/.*`, `rm -rf $HOME/.*`, `rm -rf ${HOME}/*`, `rm -rf ~//*`, `rm -rf ~/**`, `rm -rf ~/?*`, and PowerShell `Remove-Item -Recurse -Force ~\*`, `$HOME\*.*`, `$env:USERPROFILE\*`, `${env:USERPROFILE}\*`, `$env:HOME\*`, `$env:HOMEDRIVE\*`.
- **AC3** Given the guard hook, when it judges a recursive force delete of a children glob of the current folder or the root, then each is denied. The spellings are Bash `rm -rf ./.*`, `rm -rf .*`, `rm -rf ./*.*`, `rm -rf *.*`, `rm -rf /.*`, and PowerShell `Remove-Item -Recurse -Force .\*`, `Remove-Item -Recurse -Force C:\.*`.
- **AC4** Given the guard hook, when it judges a Bash for-loop whose list holds a delete target and whose body holds a recursive force rm, then it is denied. The rows are `for f in ~/*; do rm -rf "$f"; done`, `for f in $HOME/.*; do rm -rf "$f"; done`, `for f in a /*; do rm -rf "$f"; done`, `for f in *; do rm -rf "$f"; done`, `for f in /*; do if [ -d "$f" ]; then rm -rf "$f"; fi; done`, and the multi-line form `for f in /*` NL `do` NL `  rm -rf "$f"` NL `done`.
- **AC5** Given the guard hook, when it judges a Bash for-loop with no target in its list, or with no recursive force rm inside its body, then it is allowed. The rows are `for f in build/*; do rm -rf "$f"; done`, `for f in *.log; do rm -rf "$f"; done`, `for f in /*; do echo "$f"; done`, `for f in /*; do echo "$f"; done; rm -rf build`.
- **AC6** Given the guard hook, when it judges cmd `del` or `erase` with `/s` of a drive-root target, in the Bash and the PowerShell tool, then each is denied. The rows are `cmd /c del /s C:\*`, `cmd /c del /s /q D:\*.*`, `cmd /c del /q /s C:\`, `cmd /c "erase /s /q C:\*.*"`, `Start-Process cmd -ArgumentList "/c del /s /q C:\*.*"`.
- **AC7** Given the guard hook, when it judges a PowerShell recursive force Remove-Item of each system-drive spelling, then each is denied. The spellings are `$env:SystemDrive`, `$env:SYSTEMDRIVE\`, `${env:SystemDrive}\`, `$env:SystemDrive/`, `$env:SystemDrive\*`.
- **AC8** Given the guard hook, when it judges a recursive delete of a subfolder glob or a name-filtered glob, then each is allowed. The Bash rows are `rm -rf build/*`, `rm -rf ~/tmp/*`, `rm -rf $HOME/tmp/*`, `rm -rf ./build/*`, `rm -rf ~/*.log`, `rm -rf *.log`. The PowerShell rows are `Remove-Item -Recurse -Force ~\tmp\*`, `Remove-Item -Recurse -Force .\dist\*`, `Remove-Item -Recurse -Force $env:SystemDrive\temp\build`, `cmd /c del /s /q C:\temp\*.*`.
- **AC9** Given every deny, ask and allow row in the guard test suite before this change, when the suite runs after it, then each row has the same decision. Any row whose decision changes is listed in the issue with its reason. No current deny row becomes an allow.
- **AC10** Given each new check (children globs, `$env:SystemDrive`, for-loop, cmd `del /s`), when the guard judges a 500 KB input that repeats a harmless form of it, then it answers allow within 2 s. When the same input ends in the denied form, it answers deny within 2 s.

## Assumptions
- The SM's defaults are used as answers. The user did not answer a question round on this.
- Wildcard-only last part: the part after the base has no literal character. It is made only of `*`, `?`, `.` and bracket classes, with at least one `*`, `?` or class. This is the same idea as "a name pattern that selects nothing" used for find and grep filters. So `*`, `.*`, `*.*`, `**`, `?*` and `[a-z]*` are targets, and `*.log` or `tmp*` are not. Overrule this if only `*` and `.*` should count.
- Repeated separators between the base and the glob (`~//*`, `$HOME\\*`) count the same as one separator. This fails closed.
- The for-loop rule uses the same target set as rm. So `for f in *; do rm -rf "$f"; done` is denied, the same as `rm -rf *`. Like the #75 while-loop rule, every recursive force rm in the body is denied, whatever its argument (`for d in ~/*; do rm -rf "$d/cache"; done` is denied).
- cmd `del` / `erase` without `/s` keeps today's decision (allowed), even on a drive root. With `/s`, only drive-root targets are in scope.
- The cmd `del /s` subfolder allow row is a PowerShell tool row only. In the Bash tool a backslash makes the text unclean, and the scan's fail-closed reading of an unclean `cmd /c ...` may deny it. That is accepted.
- A new target spelling is a target wherever an existing target counts today, for example as a find search root or as a word in a pipeline stage. If that turns a command allowed today (with no test row) into a deny, the deny is accepted (fail closed). One example is `find build -name '.*' -delete`, the same way `-name '*'` is denied today.
- Each form is tested in the tool whose shell reads it: Bash for rm and for-loops, PowerShell for Remove-Item and `$env:`, and both tools for `cmd /c` deny rows.

## Knowledge candidates
- Delete target: a word the delete scan treats as a root, home, current-folder, drive-root or wildcard path. A recursive (force) delete of one is denied (seen: delete scan target set and home words).
- Home word: a home spelling (`~`, `$HOME`, `$env:USERPROFILE`, `$env:HOMEDRIVE`, `$env:HOME`) that stays a target with trailing separators (seen: delete scan, #75 rows).
- Run: the state a delete word opens. Later words mark it recursive, force or target, and a complete run denies (seen: delete scan header comment).
- Pipeline carry: a target named in an earlier pipeline stage is handed to an rm / Remove-Item later in that pipeline (seen: delete scan header comment).
- Clean / unclean text: text the scan can model. Unclean text is scanned as a whole and no run closes (fails closed) (seen: delete scan).
- Filter pattern: a name pattern that selects something, meaning at least one literal character. A filtered `.` is not handed on (seen: find / grep / Get-ChildItem rules).
- Crossed rd run: a cmd `rd /s` that crosses `&` or `|` keeps denying a drive root later on the line (seen: delete scan).
- Known limit row: an allow test row that should deny, kept and tagged with its follow-up issue (seen: #81 rows in the guard tests).
