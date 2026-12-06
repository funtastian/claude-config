# Plan #70: Guard delete rules: slow Remove-Item check, matches across separators, PowerShell `*>` false positive, missed rd/rmdir alias

## Reproduction
1. Send the guard a PowerShell command of about 480 KB that is built to be slow for the Remove-Item delete rule (one line that repeats the Remove-Item word with its flags). Time the decision.
2. In the Bash tool, send `rm -rf build 2>/dev/null; ls ~`. In the PowerShell tool, send `Remove-Item -Recurse -Force x; Get-ChildItem C:\`.
3. In the PowerShell tool, send `Remove-Item -Recurse -Force .\dist *>$null`.
4. In the PowerShell tool, send `rd -Recurse -Force C:\` and `rmdir -Recurse -Force C:\`.

## Expected
1. The guard answers in under 2 s, well inside the 15 s hook timeout.
2. Both commands are allowed: the root or home path belongs to a different command after `;`, `&&` or `|`, not to the delete.
3. The command is allowed: `*>` is PowerShell's "redirect all streams", not a wildcard target.
4. Both commands are denied as a recursive force delete of a drive root.

## Actual
1. The Remove-Item rule takes about 14 s, close to the 15 s hook timeout.
2. Both commands are denied (this was already the case before #20).
3. The command is denied because the `*` of `*>` is read as the wildcard target (new since #20).
4. Both commands are allowed (this was already the case before #20).

## Scope
- S1: Every delete rule (rm, Remove-Item, cmd `rd`/`rmdir /s`, PowerShell `rd`/`rmdir` alias) answers in under 2 s on 500 KB hostile inputs.
- S2: A root, home or wildcard path that comes after a command separator (`;`, `&&`, `|`) no longer counts as the target of an `rm` or `Remove-Item` delete before that separator.
- S3: In the PowerShell tool, the `*` of a redirect-all-streams operator (`*>`, `*>>`, `*>&1`) is not read as a wildcard target.
- S4: PowerShell's `rd` and `rmdir` aliases of Remove-Item, used with `-Recurse` and `-Force` (PowerShell syntax) on a root, home or wildcard path, are denied.
- S5: Every existing deny and ask decision keeps holding; the only decisions that change are the false positives listed above becoming allow.

## Out of scope
- Item 5 of the issue: text that quotes a root delete (for example a heredoc issue body) stays denied. This is accepted behavior.
- Other Remove-Item aliases not named in the issue (`ri`, `del`, `erase`). They are not caught today either; a candidate follow-up.
- cmd `rd /s` / `rmdir /s` matching across cmd's `&` separator. The issue names only the rm and Remove-Item rules for item 2.
- Changes to the git ask rules, the mention masking, or the other deny rules (disk formatting, mkfs/dd, fork bomb).

## Acceptance criteria
- **AC1** (regression, S1) Given the PowerShell tool and a one-line command of 500 KB that repeats `Remove-Item -Recurse -Force x ` with no root, home or wildcard target, when the guard judges it, then the decision is allow and arrives in under 2 s (measured the same way as the existing 500 KB timing tests).
- **AC2** (S1) Given, for each delete rule (rm in Bash, Remove-Item in PowerShell, cmd `rd /s /q` in Bash, PowerShell `rd -Recurse -Force` in PowerShell), a one-line 500 KB input that repeats that rule's delete word and flags, once with a harmless target only and once ending in a drive root or `/` target, when the guard judges each input, then each decision arrives in under 2 s and is allow for the harmless input and deny for the one ending in a root.
- **AC3** (S2) Given the Bash tool, when the guard judges `rm -rf build 2>/dev/null; ls ~`, `rm -rf build && ls /` and `rm -rf build | ls ~`, then each is allowed.
- **AC4** (S2) Given the PowerShell tool, when the guard judges `Remove-Item -Recurse -Force x; Get-ChildItem C:\`, `Remove-Item -Recurse -Force x && Get-ChildItem C:\` and `Remove-Item -Recurse -Force x | Get-ChildItem C:\`, then each is allowed.
- **AC5** (S2, fail closed) Given a separator that splits two deletes or sits inside quotes, when the guard judges `rm -rf build; rm -rf /` (Bash), `rm -rf "a;b" /` (Bash) and `Remove-Item -Recurse -Force x; Remove-Item -Recurse -Force C:\` (PowerShell), then each is denied.
- **AC6** (S3) Given the PowerShell tool, when the guard judges `Remove-Item -Recurse -Force .\dist *>$null`, `Remove-Item -Recurse -Force .\dist *>> log.txt` and `Remove-Item -Recurse -Force .\dist *>&1`, then each is allowed.
- **AC7** (S3, fail closed) Given a real `*` target, when the guard judges `Remove-Item -Recurse -Force * *>$null` (PowerShell), `Remove-Item -Recurse -Force *` (PowerShell) and `rm -rf x *>/dev/null` (Bash), then each is denied.
- **AC8** (S4) Given the PowerShell tool, when the guard judges `rd -Recurse -Force C:\`, `rmdir -Recurse -Force C:\`, `rd -r -fo D:\` and `rmdir -Recurse -Force ~`, then each is denied; and given the Bash tool, `pwsh -c "rd -Recurse -Force C:\"` is denied.
- **AC9** (S4) Given the PowerShell tool, when the guard judges `rd -Recurse -Force .\build` and `rmdir .\build`, then each is allowed.
- **AC10** (S5) Given the guard's existing test suite, when it runs after the change, then every existing deny and ask row passes unchanged, and every row of AC1 to AC9 is present in the suite and passes.

## Assumptions
- Security stance as in #20: a missed dangerous delete (false negative) is worse than a blocked harmless one (false positive). Where the guard cannot model a command's text (substitutions, escapes, heredocs, here-strings, unterminated quotes), it keeps judging the text as a whole, so commands like those in AC3/AC4 that also contain such constructs may still be denied. This is accepted.
- The PowerShell `rd`/`rmdir` alias is judged like Remove-Item: it needs both a recursive and a force flag (abbreviations allowed, as for Remove-Item) and a root, home or wildcard target. `rd -Recurse C:\` without `-Force` stays allowed, same as `Remove-Item -Recurse C:\` today.
- The alias is denied whichever tool carries it (PowerShell tool, or nested in a `pwsh -c` / `powershell -Command` call from Bash), to fail closed.
- The `*>` exception applies only in the PowerShell tool; in Bash, `*` followed by `>` stays a wildcard target (AC7).
- "500 KB hostile inputs" means the input shapes in AC1/AC2 plus the shape recorded in the #20 review (about 480 KB, about 14 s); the Dev may add further hostile shapes, each held to the same 2 s limit.
- The 2 s limit is measured end to end per guard call on the machine that runs the test suite, as the existing timing tests do.

## Knowledge candidates
- Delete rule: one of the guard's recursive-delete checks (rm, Remove-Item, cmd rd/rmdir /s, PowerShell rd/rmdir alias), each denying a recursive delete of a root, home or wildcard target (seen: issue #70, guard header comment).
- Redirect all streams: PowerShell's `*>` / `*>>` / `*>&1` operators; the `*` there is not a path (seen: issue #70 item 3).

## Answers
- Security stance -> as in #20: false negatives are worse than false positives; every existing deny/ask decision keeps holding, except the listed false positives becoming allow.
- Item 5 (quoted examples in text) -> accepted behavior, out of scope.
- Performance criterion -> every delete rule answers in under 2 s on 500 KB hostile inputs.
- Further open points -> no questions; recorded as assumptions.
