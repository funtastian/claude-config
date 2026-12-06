# Plan #72: Guard delete rules: find -delete, xargs, ${HOME}, pipeline Remove-Item, ri/del/erase aliases, slow dd rule

## Reproduction
1. In the Bash tool, send `find / -delete`, `find / -exec rm -rf {} +` and `echo / | xargs rm -rf`.
2. In the PowerShell tool, send `Remove-Item –Recurse –Force C:\` (parameters typed with an en dash).
3. In the Bash tool, send `rm -rf ${HOME}`.
4. In the PowerShell tool, send `Get-Item C:\ | Remove-Item -Recurse -Force`.
5. In the Bash tool, send `cmd /c rd /s /q C:\\`, `cmd /c rd /s /q C:\.` and `cmd /c rd /s /q C:\*`.
6. In the PowerShell tool, send `ri -Recurse -Force C:\`, `del -Recurse -Force C:\` and `erase -Recurse -Force C:\`.
7. Send the guard one 500 KB line that repeats `dd x ` and time the decision.

## Expected
1-6. Each command is denied as a recursive delete of a root, home or wildcard path.
7. The guard answers in under 2 s, well inside the 15 s hook timeout.

## Actual
1-6. Each command is allowed. All of these gaps existed before #70.
7. The `dd` rule is quadratic on long input, so its time grows with the square of the line length (the issue reports this; no time was measured for this plan).

## Scope
- S1: `find` with `-delete` whose start path is a root, home or wildcard path is denied.
- S2: A recursive force `rm` that gets its target from earlier in the same command is denied when that target is a root, home or wildcard path. This covers the start path of `find ... -exec rm` and input piped into `xargs rm`.
- S3: PowerShell parameters typed with an en dash (or another dash that PowerShell reads as a hyphen) count the same as parameters typed with a hyphen.
- S4: `${HOME}` counts as a home target, the same as `$HOME`.
- S5: A Remove-Item (or one of its aliases) with recursive and force parameters is denied when an earlier stage of the same pipeline names a root, home or wildcard path.
- S6: The drive-root spellings `C:\\`, `C:\.` and `C:\*` (any drive letter) count as drive-root targets.
- S7: PowerShell's `ri`, `del` and `erase` aliases of Remove-Item are judged like Remove-Item.
- S8: The `dd` rule answers in under 2 s on a 500 KB hostile input. The new delete forms (S1, S2, S5, S7) meet the same limit.
- S9: Every other existing decision holds in both directions. The only changes are the fixes above and the accepted S5 deviations recorded in #70's design.

## Out of scope
- The two "over-strict, fails closed" items in the issue: a quoted `git -c` value that ends the prefix, and the prefixes not named in the accepted S5 deviations (`A=1 rm`, `sudo -u bob rm`, `nice -n 5 rm`). Both are accepted for now.
- Changes to the git ask rules, the mention masking, and the other deny rules (disk formatting, mkfs, fork bomb), apart from the `dd` timing.
- The gaps listed under Findings.

## Findings
- `rm -rf ~/*`, `rm -rf $HOME/` and `rm -rf $HOME/*` are allowed today because these spellings are not in the target set. This is the same class of missed delete as this issue (the whole home folder is wiped).
- cmd's own `del /s /q C:\*` (a recursive file delete, not the PowerShell alias) is not caught. It removes every file on the drive.
- `Get-ChildItem C:\ -Recurse | Remove-Item -Force` puts the recursive flag on the earlier pipeline stage, so S5 does not catch it. It still deletes everything under the drive.
- `find / -exec rm {} +` and `find / -type f -exec rm -f {} +` (rm without `-r`) delete every file in the tree. Under assumption A3 they stay allowed, just as `rm -f /*` is allowed today.
- `find -delete` with no start path (GNU find then starts at `.`) is not covered by S1. It behaves like `find . -delete`.

## Acceptance criteria
- **AC1** (regression, S1) Given the Bash tool, when the guard judges `find / -delete`, `find ~ -delete`, `find $HOME -type d -delete`, `find /* -delete`, `find . -delete` and `find . -name '*.tmp' -delete`, then each is denied.
- **AC2** (S2) Given the Bash tool, when the guard judges `find / -exec rm -rf {} +`, `find ~ -exec rm -rf {} \;`, `echo / | xargs rm -rf`, `find ~ -print0 | xargs -0 rm -rf` and `ls -d /* | xargs rm -rf`, then each is denied.
- **AC3** (S1, S2, harmless forms) Given the Bash tool, when the guard judges `find build -delete`, `find ./build -name '*.o' -delete`, `find / -name '*.log' -print`, `find build -exec rm -rf {} +`, `echo build | xargs rm -rf` and `ls /; rm -rf build`, then each is allowed.
- **AC4** (S3) Given the PowerShell tool, when the guard judges `Remove-Item –Recurse –Force C:\` (en dash), `Remove-Item –r –fo ~` (en dash), `Remove-Item —Recurse —Force C:\` (em dash) and `rd –Recurse –Force C:\` (en dash), then each is denied. Given the Bash tool, `pwsh -c "Remove-Item –Recurse –Force C:\"` (en dash) is denied. Given the PowerShell tool, `Remove-Item –Recurse –Force .\build` (en dash) is allowed.
- **AC5** (S4) Given the Bash tool, when the guard judges `rm -rf ${HOME}`, `rm -rf "${HOME}"` and `sudo rm -rf ${HOME}`, and given the PowerShell tool `Remove-Item -Recurse -Force ${HOME}`, then each is denied. Given the Bash tool, `rm -rf ${HOME}/build` is allowed.
- **AC6** (S5) Given the PowerShell tool, when the guard judges `Get-Item C:\ | Remove-Item -Recurse -Force`, `Get-ChildItem ~ | Remove-Item -Recurse -Force`, `Get-Item $HOME | Remove-Item -Recurse -Force`, `Get-ChildItem C:\ | Where-Object { $_.Name } | Remove-Item -Recurse -Force` and `Get-Item C:\ | ri -Recurse -Force`, then each is denied. Given the PowerShell tool, `Get-ChildItem .\build | Remove-Item -Recurse -Force` and `Get-ChildItem C:\; Remove-Item -Recurse -Force .\build` are allowed.
- **AC7** (S6) Given the Bash tool, when the guard judges `cmd /c rd /s /q C:\\`, `cmd /c "rd /s /q C:\."` and `cmd /c rd /s /q C:\*`, and given the PowerShell tool `cmd /c rd /s /q C:\.`, `Remove-Item -Recurse -Force C:\*`, `Remove-Item -Recurse -Force D:\.` and `Remove-Item -Recurse -Force C:/*`, then each is denied. Given the Bash tool, `cmd /c rd /s /q C:\\build` is allowed, and given the PowerShell tool, `Remove-Item -Recurse -Force C:\build\*` is allowed.
- **AC8** (S7) Given the PowerShell tool, when the guard judges `ri -Recurse -Force C:\`, `del -Recurse -Force C:\`, `erase -Recurse -Force ~`, `del -r -fo *` and `ri -Recurse -Force $HOME`, and given the Bash tool `pwsh -c "del -Recurse -Force C:\"`, then each is denied. Given the PowerShell tool, `del .\file.txt`, `ri -Recurse -Force .\build` and `erase -Recurse -Force .\tmp` are allowed.
- **AC9** (S8) Given a one-line 500 KB input that repeats a shape, the guard's decision on each of these inputs arrives in under 2 s, measured end to end per guard call the same way as the existing 500 KB timing tests:
  - Bash, repeating `dd x ` with no `of=/dev/`: allow.
  - Bash, the same input ending in `dd if=/dev/zero of=/dev/sda`: deny.
  - Bash, repeating `find build -delete `: allow.
  - Bash, repeating `echo build | xargs rm -rf `: allow.
  - PowerShell, repeating `Get-Item x | Remove-Item -Recurse -Force `: allow.
  - PowerShell, repeating `del -Recurse -Force x `: allow.
- **AC10** (S9) Given the guard's existing test suite, when it runs after the change, then every existing deny, ask and allow row passes unchanged, and every row of AC1 to AC9 is in the suite and passes.

## Assumptions
- A1 Security stance as in #20/#70: a missed dangerous delete (false negative) is worse than a blocked harmless command (false positive). Text the guard cannot model is still judged as a whole, so a command like those in AC3/AC6 that also holds such constructs may still be denied. This is accepted.
- A2 The new forms use the same target set as the direct delete rules: root, home and wildcard paths, including `.`, `..` and `*`. `find` filters (`-name`, `-type`, ...) are not read, to fail closed. As a result, `find . -name '*.tmp' -delete` is denied (AC1), the same way `rm -rf *` is denied today. The user can overrule this at the checkpoint. In that case AC1 would keep only the root and home start paths.
- A3 The flag requirements stay those of the direct form. `find -delete` needs no flags. rm (inside `find -exec` or after `xargs`) needs both recursive and force. Remove-Item and its aliases need both `-Recurse` and `-Force`. So `find / -exec rm -r {} +` and `Get-Item C:\ | Remove-Item -Recurse` stay allowed, as `rm -r /` and `Remove-Item -Recurse C:\` are today.
- A4 "Earlier in the same command" means the start path of the same `find` (S1, S2), or an earlier stage of the same pipeline joined by `|` (xargs in S2, Remove-Item in S5). In clean text, a target before `;`, `&&`, `||`, `&` or a Bash newline does not count (AC3 `ls /; rm -rf build`, AC6 `Get-ChildItem C:\; ...` stay allowed). Whether a plain rm with no xargs after a pipe (`echo / | rm -rf build`, where rm ignores its input) is denied is not fixed by this plan. Either outcome passes.
- A5 Dashes: PowerShell also accepts the em dash and the horizontal bar as a hyphen, so all three count (AC4 pins en dash and em dash). This applies only to PowerShell-style parameters (Remove-Item, its aliases and the PowerShell `rd`/`rmdir` alias), in either tool. Bash `rm` with an en dash is not a flag and stays as today.
- A6 `${HOME}` counts in both tools: PowerShell's `${HOME}` is the same variable as `$HOME`. Subpaths such as `${HOME}/build` are not targets, the same as `$HOME/build` today.
- A7 The drive-root spellings of S6 count for every delete rule (cmd `rd /s`, rm, Remove-Item and its aliases, the crossed `rd` run), for any drive letter, in any letter case, and also with a forward slash (`C:/.`, `C:/*`; AC7 pins `C:/*`).
- A8 The aliases `ri`, `del` and `erase` are denied whichever tool carries them, as the `rd`/`rmdir` alias was in #70. The deny reason text is not fixed. cmd's own `del /s` is not part of this issue (see Findings).
- A9 Issue #65 (git rules, same file) may merge first. All criteria are behavior only. If #65 changes git ask rows, AC10 is checked against the suite as it stands after that merge.
- A10 The 2 s limit is measured end to end per guard call on the machine that runs the test suite, as the existing timing tests do. The test keeps 2 to 4 times headroom below the limit, per the lean standard. The Dev may add more hostile shapes, and each one is held to the same limit.

## Knowledge candidates
- Target set: the paths the delete rules treat as root, home or wildcard (`/`, `/*`, `~`, `~/`, `$HOME`, `*`, `.`, `..`, `$env:USERPROFILE`, `$env:HOMEDRIVE`, `/c`, drive roots `X:`, `X:\`, `X:/`) (seen: guard delete scan, issue #72).
- Remove-Item aliases: the PowerShell names that run Remove-Item (`rd`, `rmdir`, and after this issue `ri`, `del`, `erase`) and are judged like Remove-Item (seen: issues #70, #72).
- Accepted S5 deviations: the decision changes #70 accepted on purpose under the fail-closed stance (non-bare delete words keep their run open; listed prefix words keep command position) (seen: work/70/design.md, issue #72).

## Answers
- Security stance -> as in #20/#70: false negatives are worse than false positives. Existing decisions hold in both directions, except the listed fixes and the accepted S5 deviations in design.md.
- Performance criterion -> a number per the lean standard: under 2 s on 500 KB.
- The two "over-strict, fails closed" items -> out of scope (accepted).
- #65 may merge first -> criteria are behavior only.
- Further open points -> no questions; recorded as assumptions.
