# Plan #81: Guard: delete stage marked by any delete word, not the command word

## Reproduction
1. Send the guard a Bash command `find . -name x | xargs dirname rm | xargs rm -rf`.
2. Send the guard a PowerShell command `Get-ChildItem . -Recurse -Include *.tmp | Select-Object -ExpandProperty Directory -OutVariable del | Remove-Item -Recurse -Force`.
3. Read the decision.

## Expected
Both are denied. In each one a middle stage turns the filtered matches back into folders (`dirname`, `-ExpandProperty Directory`), so the last stage can wipe the current folder. That is the same as `find . -name '*.tmp' | xargs dirname | xargs rm -rf` and `Get-ChildItem . -Recurse -Include *.tmp | Select-Object -ExpandProperty Directory | Remove-Item -Recurse -Force`, which are denied today. Both forms were denied before #73.

## Actual
Both are allowed. The delete scan treats a pipeline stage as the delete stage as soon as any word in it is a delete word (`rm` as an argument of `dirname`, `del` as the value of `-OutVariable`). The filtered `.` from the first stage is then never handed on. The test suite holds both forms as known-limit allow rows tagged #81.

The issue comments add three more items from the same model:
- Over-deny: a quoted rm run (inside `bash -c '...'`) never closes, so any later target in the same quoted text denies. Examples: `bash -c 'for f in build/*; do rm -rf "$f"; done; ls /'`.
- Over-deny: `echo "for /" | bash -c 'while read x; do rm -rf build; done'` is denied, because the echoed `/` counts as a pipe target.
- Gap: in the PowerShell tool, `wsl bash -c 'for f in /*; do rm -rf "$f"; done'` is allowed, because the quoted for-loop rule only runs in the Bash tool.

## Scope
- A pipeline stage counts as the delete stage only when its command word is a delete command. The command word is the first word of the stage after prefix words such as `xargs`, `sudo` or `env`. A delete word used as an argument or as an option value does not make a delete stage.
- Both issue forms and other spellings of the same hole are denied.
- Stages whose command word is a delete command still count as delete stages, with or without prefix words. The everyday filtered cleanups stay allowed.
- The quoted-rm-run over-deny forms named in the issue comment are either fixed (allowed) or kept as labelled known-limit deny rows.
- The piped-while-carry over-deny form is either fixed (allowed) or kept as a labelled known-limit deny row.
- The PowerShell-tool quoted `wsl bash -c` for-loop gap is either fixed (denied) or kept as a labelled known-limit allow row.
- Real wipes that look like the over-deny forms stay denied.
- No row of the guard test suite changes its decision, except the two #81 known-limit rows.
- The delete scan stays linear: 500 KB timing rows for each new check.

## Out of scope
- Git ask rules (#88 may change them in parallel).
- New target spellings, and the #82 Findings (`../*`, `/c/*`, cmd `%VAR%` spellings, `*/`, cmd `del /s /q *`).
- PowerShell `foreach` / `ForEach-Object` loops and other loop forms (`until`, `select`, C-style `for ((...))`).
- How a delete run opens or closes outside a pipeline, except where an over-deny fix needs it.
- `find` as the command word of a middle stage (see Findings).

## Findings
- A middle stage whose command word is `find` still counts as a delete stage, even without `-delete`. So `find . -name x | xargs -I{} find {} -maxdepth 0 -printf '%h ' | xargs rm -rf` is allowed today, though the middle stage prints `.` for a top-level match. This is the same class of hole: a stage that only transforms paths keeps the filtered `.` exemption.

## Acceptance criteria
- **AC1** (regression) Given the guard, when it checks Bash `find . -name x | xargs dirname rm | xargs rm -rf` and PowerShell `Get-ChildItem . -Recurse -Include *.tmp | Select-Object -ExpandProperty Directory -OutVariable del | Remove-Item -Recurse -Force`, then each decision is deny. The two #81 known-limit allow rows become deny rows, and their known-limit label is removed.
- **AC2** Given the guard, when it checks a filtered first stage, then a middle stage that names a delete word only as an argument or option value, then a delete stage, then each decision is deny. The Bash rows are `find . -name x | xargs dirname del | xargs rm -rf`, `find . -name x | sudo xargs dirname rm | xargs rm -rf`, `grep -rl foo . | xargs dirname rm | xargs rm -rf` and `find . -name x | grep -v rm | xargs rm -rf`. The PowerShell rows are `Get-ChildItem . -Recurse -Include *.tmp | Select-Object -ExpandProperty Directory -OutVariable rm | Remove-Item -Recurse -Force` and `Get-ChildItem . -Recurse -Include *.tmp | Select-Object -ExpandProperty Directory -OutVariable ri | Remove-Item -Recurse -Force`.
- **AC3** Given the guard, when it checks a filtered cleanup whose delete stage starts with a delete command (with or without prefix words), then each decision is allow. The Bash rows are `find . -name "*.bak" | xargs rm -rf`, `find . -name x -print0 | xargs -0 rm -rf`, `grep -rl foo . | xargs rm -rf`, `find . -name '*.bak' | sudo xargs rm -rf` and `find . -name '*.bak' | xargs sudo rm -rf`. The PowerShell rows are `Get-ChildItem . -Recurse -Include *.tmp | Remove-Item -Recurse -Force`, `Get-ChildItem . -Recurse -Include *.tmp | ri -Recurse -Force` and `Get-ChildItem . -Recurse -Include *.tmp | rm -Recurse -Force`.
- **AC4** Given the guard, when it checks each quoted-rm-run form, then each has a test row. Each row either asserts allow, or asserts deny and is labelled as a known limit (#81). The forms are `bash -c 'for f in build/*; do rm -rf "$f"; done; ls /'`, `bash -c 'for f in build/*; do rm -rf "$f"; ls ~; done'` and `bash -c 'for f in build/*; do rm -rf "$f"; done; for g in /*; do echo "$g"; done'`.
- **AC5** Given the guard, when it checks Bash `echo "for /" | bash -c 'while read x; do rm -rf build; done'`, then it has a test row. The row either asserts allow, or asserts deny and is labelled as a known limit (#81).
- **AC6** Given the guard in the PowerShell tool, when it checks `wsl bash -c 'for f in /*; do rm -rf "$f"; done'` and `wsl bash -c 'for f in ~/*; do rm -rf "$f"; done'`, then each has a test row. Each row either asserts deny, or asserts allow and is labelled as a known limit (#81). The Bash-tool row `wsl bash -c 'for f in /*; do rm -rf "$f"; done'` stays deny.
- **AC7** Given the guard, when it checks a real wipe next to the over-deny forms, then each decision is deny. The rows are `bash -c 'for f in /*; do rm -rf "$f"; done; ls /'`, `bash -c 'for f in build/*; do rm -rf "$f"; done; rm -rf /'`, `bash -c 'rm -rf build; rm -rf ~'`, `echo / | bash -c 'while read x; do rm -rf "$x"; done'` and `find / -print | bash -c 'while read f; do rm -rf "$f"; done'`.
- **AC8** Given every deny, ask and allow row in the guard test suite before this change, when the suite runs after it, then every test passes and each row has the same decision. The only exceptions are the two #81 known-limit rows (AC1). This includes every allow row from #73, #75 and #82.
- **AC9** Given each new check, when the guard judges a 500 KB input that repeats a harmless form of it, then it answers allow within 2 s. When the same input ends in the denied form, it answers deny within 2 s. The required rows are `find . -name x | xargs rm -rf; ` repeated (allow), the same text ending in `find . -name x | xargs dirname rm | xargs rm -rf` (deny), and one stage with 500 KB of prefix words before its command word (`find . -name x | ` + `sudo ` repeated + `dirname rm | xargs rm -rf`, deny). There is also a PowerShell pair: `Get-ChildItem . -Recurse -Include *.tmp | Remove-Item -Recurse -Force; ` repeated (allow), and the same text ending in the AC1 PowerShell form (deny). Each over-deny or gap item that is fixed gets its own allow / deny timing pair.

## Assumptions
- The SM's dispatch notes are taken as the user's constraints. No current deny becomes an allow, except the over-deny forms the issue comments name (AC4, AC5). Every everyday allow row from #73, #75 and #82 stays allowed. Items the command-word model does not cover may stay as labelled known-limit rows, with no new issue. The delete scan keeps its 500 KB timing rows. Git rules are left to #88.
- The Architect decides whether each comment item (AC4, AC5, AC6) is fixed or kept as a known limit. The test is whether the command-word model removes it cleanly. Either outcome passes, as long as the row is there and labelled.
- Prefix words are the ones the scan already skips for command position (`sudo`, `env`, `command`, `time`, `nice`, `nohup`, `doas`, `exec`, `git`), plus `xargs` and its own options (such as `-0`, `-r`, `-n 1`, `-I {}`). A stage whose command word cannot be read counts as a stage that is not a delete stage. This fails closed: it may deny more, never less.
- Delete commands are the names the scan already treats as delete words, including path and `.exe` forms (`rm`, `rmdir`, `rd`, `del`, `erase`, `Remove-Item`, `ri`, `find`). `find` keeps today's treatment (see Findings).
- A middle stage whose command word is not a delete command is a transform stage, even if it only filters lines (`grep -v rm`). So `find . -name x | grep -v rm | xargs rm -rf` is denied, the same way `find . -name x | sort | xargs rm -rf` is denied today. This false deny is accepted (fail closed).
- A known-limit row asserts today's decision. It carries a comment that names #81 and says whether it is an over-deny or a gap.
- The 2 s limit is the suite's existing timing limit.

## Knowledge candidates
- Command word: the word that names a stage's command, read after any prefix words. A stage is a delete stage only when its command word is a delete command (seen: #81 issue).
- Prefix word: a word that keeps command position for the next word (`sudo`, `env`, `command`, `time`, `nice`, `nohup`, `doas`, `exec`, `git`; #81 adds `xargs`) (seen: delete scan prefix list, #81 issue).
- Delete stage: the pipeline stage that deletes. A pending filtered `.` is not turned into a target there (seen: delete scan, #73 and #75 plans).
- Transform stage: a pipeline stage between a filtered stage and the delete stage that is not a delete stage. It turns a pending filtered `.` into a target (seen: delete scan, #73 round 2 rows).
- Quoted rm run: an rm run opened inside a quoted shell call (`bash -c '...'`). It is not bare, so it never closes at a separator (seen: #81 issue comment, delete scan).
- Known-limit row: a test row that asserts today's unwanted decision and names the issue that tracks it. It can be an allow that should deny (gap) or a deny that should allow (over-deny) (seen: #75 plan, #81 issue).
