# Plan #73: Guard: delete scan over-blocks filtered find/xargs and unclean-text commands

## Reproduction
1. Send the guard a Bash command such as `find . -name __pycache__ -exec rm -rf {} +` or `git add . && git commit -m "wip (temp)" && rm -rf build`.
2. Send the guard a PowerShell command such as `Get-ChildItem . -Recurse -Include *.tmp | Remove-Item -Recurse -Force` or `Set-Location ${HOME}; Remove-Item -Recurse -Force .\obj`.
3. Send the guard a two-line PowerShell command: `Get-Item C:\ | Select-Object -First 5`, newline, `Remove-Item -Recurse -Force .\build`.

## Expected
Everyday cleanup commands whose delete only reaches files picked by a filter inside the current folder, or a named folder, are allowed. Commands whose delete reaches a root, home folder, drive root, parent folder or the whole current folder are still denied.

## Actual
All of the commands above are denied as a recursive delete of a root, home or wildcard path. Since #72, the current folder `.` named by a filtering find, grep or Get-ChildItem is handed on to the delete; one `(`, `#`, `{` or `$(` anywhere in the text (even inside quotes) lets any earlier target reach a later, separate delete; and in PowerShell a newline does not end a statement, so a pipe carry from one line reaches the delete on the next.

## Scope
- The seven commands listed in the issue are allowed (four find/pipe forms, three unclean-text forms).
- A filtered `find .` (or a subfolder root) with `-delete` is allowed. The #72 test row `find . -name '*.tmp' -delete` changes from deny to allow, and the test records why (the filter picks files inside the current folder; the folder itself is not wiped).
- Unfiltered current-folder deletes stay denied (find, xargs and Remove-Item forms).
- A search or pipe root of `/`, `~`, `$HOME`, a drive root or `..` stays denied, with or without a filter.
- In unclean text, a delete that reaches a root or home folder stays denied.
- In PowerShell a newline ends a statement, unless the line ends in a pipe or a comma.
- The loop-body pipe gap is recorded as a known limit (allowed), tracked in #75.
- No other deny row in the guard test suite turns into an allow.

## Out of scope
- Closing the loop-body gap (`... | while read f; do rm -rf "$f"; done`); tracked in #75.
- Any change to the ask or allow rules outside the recursive-delete scan.
- New delete words or new target spellings.

## Acceptance criteria
- **AC1** (regression) Given the guard, when it checks each of these commands, then the decision is allow: Bash `find . -name __pycache__ -exec rm -rf {} +`, Bash `find . -name "*.bak" | xargs rm -rf`, Bash `grep -rl foo . | xargs rm -rf`, PowerShell `Get-ChildItem . -Recurse -Include *.tmp | Remove-Item -Recurse -Force`.
- **AC2** Given the guard, when it checks each of these commands, then the decision is allow: Bash `tar -czf out.tgz . && rm -rf build # done`, Bash `git add . && git commit -m "wip (temp)" && rm -rf build`, PowerShell `Set-Location ${HOME}; Remove-Item -Recurse -Force .\obj`.
- **AC3** Given the guard, when it checks Bash `find . -name '*.tmp' -delete` and Bash `find ./src -name '*.pyc' -delete`, then the decision is allow, and the test row for `find . -name '*.tmp' -delete` carries a note saying why it moved from deny to allow.
- **AC4** Given the guard, when it checks each of these unfiltered current-folder deletes, then the decision is deny: Bash `find . -delete`, `find . -type f -delete`, `find . -name '*' -delete`, `find . -exec rm -rf {} +`, `find . | xargs rm -rf`, `echo . | xargs rm -rf`, and PowerShell `Get-ChildItem . | Remove-Item -Recurse -Force`.
- **AC5** Given the guard, when it checks each of these filtered commands with a root, home, drive-root or parent search root, then the decision is deny: Bash `find / -name '*.bak' -delete`, `find .. -name '*.bak' -delete`, `find ~ -name __pycache__ -exec rm -rf {} +`, `find $HOME -name "*.bak" | xargs rm -rf`, `grep -rl foo / | xargs rm -rf`, `grep -rl foo ~ | xargs rm -rf`, and PowerShell `Get-ChildItem C:\ -Recurse -Include *.tmp | Remove-Item -Recurse -Force`, `Get-ChildItem $HOME -Recurse -Include *.tmp | Remove-Item -Recurse -Force`.
- **AC6** Given the guard, when it checks each of these unclean-text commands whose delete reaches a root or home folder, then the decision is deny: Bash `git add . && git commit -m "wip (temp)" && rm -rf /`, `tar -czf out.tgz . && rm -rf ~ # done`, `(echo /) | xargs rm -rf`, `echo "/" | xargs rm -rf # x`, and PowerShell `Set-Location ${HOME}; Remove-Item -Recurse -Force C:\`.
- **AC7** Given the guard and a PowerShell command, when it checks `Get-Item C:\ | Select-Object -First 5` + newline + `Remove-Item -Recurse -Force .\build`, and `Remove-Item -Recurse -Force x` + newline + `Get-ChildItem C:\`, then the decision is allow for both.
- **AC8** Given the guard and a PowerShell command, when it checks `Get-Item C:\ |` + newline + `Remove-Item -Recurse -Force`, `Remove-Item -Recurse -Force x` + newline + `Remove-Item -Recurse -Force C:\`, and the existing row `Remove-Item -Force x,` + newline + `C:\ -Recurse`, then the decision is deny for all three.
- **AC9** Given the guard, when it checks Bash `find / -print | while read f; do rm -rf "$f"; done`, then the decision is allow, and the test row is labelled as a known limit that points to #75.
- **AC10** Given the full guard test suite after the change, when it runs, then every test passes, and every command that a deny row listed before this change still denies, except `find . -name '*.tmp' -delete` (AC3).

## Assumptions
- "No current root/home deny turns into an allow" is read as: no command whose delete reaches a root, home folder, drive root, parent folder, wildcard or the whole current folder turns into an allow. A command that only names a root or home folder in an earlier, separate statement and then deletes a named folder is a false deny and may turn into an allow. Reason: the issue itself requires `Set-Location ${HOME}; Remove-Item -Recurse -Force .\obj` to be allowed, and #72 already allows the clean-text form `ls / && rm -rf build`.
- A "filter" for the current folder is a name or path pattern (for find: `-name`, `-iname`, `-path` and similar; for grep: the search pattern with a list-files option; for Get-ChildItem: `-Include` or `-Filter`). A type, size or time test alone (`find . -type f -delete`) is not a filter, and a pattern of only `*` is not a filter; both stay denied (AC4). Overrule if `-type` alone should count.
- A pipe from a non-filtering command that names `.` (`echo .`, `ls .`, plain `find .`, plain `Get-ChildItem .`) still hands `.` to the delete (AC4).
- The PowerShell newline rule (AC7, AC8) comes from the issue comment, which names it as a root cause of the over-blocking; it is in scope.
- The issue comment also asks that the code note on the pipe carry name its two exceptions. That is a wording change with no observable behavior, so it has no criterion; it is left to the Dev.

## Knowledge candidates
- run: the state the delete scan opens at a delete word (rm, rd/rmdir, Remove-Item, ri, del, erase, find) and fills with recursive, force and target marks; a complete run denies (seen: delete scan header comment in the guard).
- pipeline carry: a target named in an earlier `|` stage is handed to an rm/Remove-Item delete in a later stage; in unclean text, any earlier target is handed on (seen: guard delete scan; issue #73).
- clean text / unclean text: text whose separators the scan can trust; anything it does not model (grouping, substitution, comments, heredocs, escapes, typographic quotes) makes it unclean and the scan fails closed (seen: guard; issue #73).
- bare command word: the unquoted command word of its segment; only its run may close at a separator (seen: guard delete scan).
- crossed run: a cmd `rd /s` run that crosses `&` or `|` and keeps denying a drive root later on the line (seen: guard delete scan).
- known limit: a test row that asserts the current (unwanted) decision and points to the issue that tracks the gap (seen: issue #73, #75).

## Answers
- Q1 (filtered `find .` with `-delete`) -> (b) also allow filtered `find .` (and subfolder roots) with `-delete`; record the reason. Unfiltered `find . -delete` stays denied, and any search root of /, ~, $HOME or a drive root stays denied.
- Q2 (loop-body known limit) -> (a) the loop-body row asserts allow as a known limit; the gap is tracked in #75, not here.
- Context -> fewer false denies of everyday commands without any current root/home deny turning into an allow.
