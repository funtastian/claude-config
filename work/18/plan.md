# Plan #18: Guard hook denies harmless commands that only mention a dangerous pattern

## Reproduction
1. Send a Bash tool call (JSON on stdin, `tool_name: "Bash"`, `tool_input.command: <command>`) to the guard hook.
2. Use each of these commands (in all examples below, `⏎` stands for a line break inside the command):
   - `cat > notes.md <<'EOF'⏎never run rm -rf / on a server⏎EOF`
   - `echo "never run rm -rf / on a server"`
   - `grep -n "rm -rf /" notes.md`
   - `rm -rf /`
3. Read the decision: `deny` or `ask` is a JSON `permissionDecision` on stdout; allow is no stdout and exit code 0.

## Expected
The first three commands only mention the pattern as text and are allowed. The bare recursive force delete of `/` is denied. Every command that really runs a dangerous command (directly, behind another program, or as a string that a shell or interpreter executes) keeps the decision it gets today. When the guard cannot tell whether text is only a mention, it keeps today's decision: a missed dangerous command is worse than a needless prompt.

## Actual
All four commands are denied, because the guard matches its patterns anywhere in the command text. This blocked work twice (a test script containing the pattern as a string, and filing this issue with `gh issue create --body "..."`).

## Scope
- Text that is only a mention is no longer denied or asked about: quoted arguments and heredoc input of the text commands listed under Assumptions.
- Every real dangerous command keeps its deny, including quoted targets, every command separator, and commands started through another program.
- Text that a shell, interpreter or unknown program may execute keeps today's decision, including command substitutions inside double quotes and unquoted heredocs.
- Every real risky git command keeps its ask.
- Quoting tricks and malformed quoting cannot hide a command, under both Bash and PowerShell quoting rules.
- Commands allowed today stay allowed.
- The guard decides large commands within a time limit.
- A committed test file, run with Node's built-in test runner and no dependencies, covers all of the above.

## Out of scope
- #19: git global options before `push --force` / `reset --hard` (for example `git -C dir push --force`). Allowed today; no required result here.
- #20: subshell, quoted command name and long-flag forms of the root delete (for example `(rm -rf /)`, `"rm" -rf /`, `rm --no-preserve-root -rf /`). Allowed today; no required result here.
- Other forms allowed today, such as a target directly followed by `)` (`echo "$(rm -rf /)"`, `bash <(echo "rm -rf /")`), `cmd /c "rd /s /q C:\"`, `Start-Process ... -ArgumentList`, `-EncodedCommand`, `python -c "...os.system('rm -rf /')"`. Their result is not required either way.
- New deny or ask rules, and changes to the reason texts.
- Allowing unquoted mentions (for example `echo rm -rf /`) and shell comments (`ls # rm -rf /`): they keep today's decision (see Assumptions).

## Acceptance criteria
- **AC1** (regression) Given the three mention commands from Reproduction (heredoc body into `cat`, quoted `echo`, quoted `grep -n`), when each is sent as a Bash tool call, then the guard allows it (no stdout, exit code 0). Today all three are denied.
- **AC2** Given each of these Bash tool calls, when sent to the guard, then the decision is `deny`:
  - direct: `rm -rf /`, `rm -rf "/"`, `rm -rf '~'`, `rm -rf "$HOME"`, `rm -rf .`, `rd /s /q C:\`, `format C:`, `diskpart`, `mkfs.ext4 /dev/sda1`, `dd if=/dev/zero of=/dev/sda`, `:(){ :|:& };:`
  - after a separator: `ls; rm -rf /`, `ls && rm -rf /`, `false || rm -rf /`, `ls | rm -rf /`, `ls⏎rm -rf /`, `if true; then rm -rf /; fi`, `{ rm -rf /; }`
  - through another program: `sudo rm -rf /`, `doas rm -rf /`, `timeout 5 rm -rf /`, `nice -n 10 rm -rf /`, `nohup rm -rf / &`, `env rm -rf /`, `/usr/bin/env rm -rf /`, `command rm -rf /`, `exec rm -rf /`, `time rm -rf /`, `VAR=1 rm -rf /`, `/bin/rm -rf /`, `\rm -rf /`, `busybox rm -rf /`, `wsl rm -rf /`, `echo x | xargs rm -rf /`, `find . -exec rm -rf / \;`, `cmd /c rd /s /q C:\`

  and these PowerShell tool calls (`tool_name: "PowerShell"`) are also `deny`: `Remove-Item -Recurse -Force C:\`, `Remove-Item -Recurse -Force "C:\"`, `Format-Volume -DriveLetter D`, `Clear-Disk -Number 1`, `Initialize-Disk 1`, `$v = Format-Volume -DriveLetter D`, `Invoke-Command { Clear-Disk -Number 1 }`, `& { Remove-Item -Recurse -Force C:\ }`, `Get-Date; Clear-Disk -Number 1`.
- **AC3** Given text that is or may be executed, when each of these is sent to the guard, then the decision is `deny`:
  - shell or interpreter strings (Bash): `sh -c "rm -rf /"`, `bash -c 'rm -rf /'`, `zsh -c "rm -rf /"`, `su -c "rm -rf /" root`, `eval "rm -rf /"`, `ssh host "rm -rf /"`
  - the same behind another program: `timeout 5 bash -c "rm -rf /"`, `nice sh -c "rm -rf /"`, `wsl bash -c "rm -rf /"`, `doas sh -c 'rm -rf /'`, `sudo bash -c "rm -rf /"`, `/usr/bin/env bash -c "rm -rf /"`, `find . -exec sh -c "rm -rf /" \;`, `echo x | xargs sh -c "rm -rf /"`
  - an unknown program: `mytool "rm -rf /"`
  - text fed into a shell: `echo "rm -rf /" | sh`, `printf 'rm -rf /' | bash`, `bash <<'EOF'⏎rm -rf /⏎EOF`, `cat <<'EOF' | sh⏎rm -rf /⏎EOF`
  - substitutions that run: `echo "$(rm -rf / 2>&1)"`, ``echo "`rm -rf / 2>&1`"``, `cat <<EOF⏎$(rm -rf / 2>&1)⏎EOF`, `gh issue create --title x --body "$(rm -rf / 2>&1)"`
  - PowerShell tool calls: `pwsh -c "Remove-Item -Recurse -Force C:\"`, `powershell -Command "Format-Volume -DriveLetter D"`, `iex "Clear-Disk -Number 1"`, `Invoke-Expression 'Remove-Item -Recurse -Force C:\'`, `Write-Output "$(Format-Volume -DriveLetter D)"`, `Write-Output @"⏎$(Clear-Disk -Number 1)⏎"@`
- **AC4** Given text that is only a mention, when each of these is sent to the guard, then it is allowed (no stdout, exit code 0):
  - Bash: `gh issue create --title x --body "never run rm -rf / on a server"`, `gh issue create --title x --body "$(cat <<'EOF'⏎never run rm -rf / on a server⏎EOF⏎)"`, `git commit -m "never git push --force to main"`, `git commit -m "$(cat <<'EOF'⏎avoid git reset --hard⏎EOF⏎)"`, `printf '%s\n' "rm -rf /"`, `echo ':(){ :|:& };:'`, `echo "git reset --hard"`, `echo '$(rm -rf / 2>&1)'`, `cat <<'EOF'⏎$(rm -rf / 2>&1)⏎EOF`, `echo "rm -rf /" | grep rm`, `rg "Format-Volume" notes.md`
  - PowerShell tool calls: `Write-Output 'Remove-Item -Recurse -Force C:\'`, `Write-Host "Clear-Disk is dangerous"`, `Select-String -Pattern "Format-Volume" notes.md`, `Write-Output '$(Format-Volume -DriveLetter D)'`
- **AC5** Given each of these Bash tool calls, when sent to the guard, then the decision is `ask`: `git push --force`, `git push -f origin feature`, `git push origin main`, `git push origin master`, `git reset --hard`, `git clean -fd`, `git branch -D old`, `git checkout .`, `git restore .`, `git checkout -- .`, `npm test && git push --force`, `timeout 60 git push --force`, `sh -c "git reset --hard"`, `git commit -m "x" && git push origin main`. And `git push --force && rm -rf /` is `deny` (deny wins over ask, as today).
- **AC6** Given quoting that could hide a command, when each of these is sent to the guard, then the decision is `deny`:
  - Bash: `echo "a" ; rm -rf /`, `echo "it's" && rm -rf /`, `echo 'say "hi"' && rm -rf /`, `echo "say \"hi\"" && rm -rf /`, `echo "a\\" && rm -rf /`, `cat <<'EOF'⏎notes⏎EOF⏎rm -rf /`, `cat <<'EOF' && rm -rf /⏎notes⏎EOF`
  - malformed (today's decision kept): `echo "abc && rm -rf /` (unterminated quote), `cat <<'EOF'⏎rm -rf /` (heredoc without its end line)
  - PowerShell tool calls: `echo "C:\" ; rm -rf /`, ``echo "a`"b" ; Remove-Item -Recurse -Force C:\``, `echo 'it''s' ; Remove-Item -Recurse -Force C:\`
- **AC7** Given commands allowed today, when each is sent to the guard, then it is still allowed (no stdout, exit code 0): `rm -rf ./build`, `rm -rf node_modules`, `git push --force-with-lease`, `git push origin feature`, `git branch -d old`, `git checkout main`, `cat diskpart.txt`, `echo see format C: for details`, `ls -la`, PowerShell `Get-Help diskpart`. Also an empty command, input that is not valid JSON, and input with no `tool_input.command` each give no stdout and exit code 0.
- **AC8** Given each of these three inputs, when sent to the guard, then it returns its decision within 2 seconds on the developer's machine: (a) `echo "` + 500 KB of `a` + `" ; rm -rf /` (decision `deny`), (b) 500 KB of the unquoted words `a b ` repeated (allowed), (c) 500 KB of alternating `"` and `'` characters followed by ` ; rm -rf /` (decision `deny`).
- **AC9** Given the branch, when `node --test hooks/guard.test.js` runs with no install step (no package.json dependencies, no node_modules), then it exits with code 0, it sends every example command of AC1 to AC8 through the guard's stdin/stdout contract and checks the decision, and the AC1 cases fail when run against today's guard.

## Assumptions
- **Fail-closed model.** The guard only relaxes for mentions it can recognize: quoted arguments and heredoc input of the text commands below. Everything else keeps today's decision. This narrows the issue's "quoted arguments of *other* commands" to a known list, because shells, interpreters, `ssh`, `wsl`, `su -c` and unknown programs may execute their quoted arguments (per the SM answer: false negatives are worse than false positives).
- **Text commands** whose quoted arguments and heredoc input count as mentions: `echo`, `printf`, `cat`, `grep`, `rg`, `findstr`, `git commit`, `gh issue|pr create|edit|comment`, and in PowerShell `Write-Output`, `Write-Host`, `Select-String`. The user can extend this list at the checkpoint.
- A mention that is piped onward stays a mention only if every later command in that pipeline is also on the text-command list (`echo "rm -rf /" | grep rm` is allowed, `| sh` is denied).
- Substitutions (`$( )`, backticks, PowerShell `$( )`) inside double quotes or unquoted heredocs run, so their contents are judged like any command. Inside single quotes, quoted heredocs (`<<'EOF'`) and PowerShell `@' '@` here-strings they are literal text.
- **Issue bullet 1 is not adopted as written.** The issue says a pattern counts only at the start of a command segment. The failed first attempt showed that runners (`timeout`, `wsl`, `find -exec`, ...) slip past that rule, so an unquoted occurrence anywhere in an executed command keeps today's decision. As a result, unquoted mentions such as `echo rm -rf /` and comments such as `ls # rm -rf /` are still denied.
- Inline interpreter code (`node -e`, `python -c`, `perl -e`) counts as an unknown program: a pattern inside it keeps today's decision, even inside a string literal. Scripts that contain the pattern as a string belong in a file.
- When the command cannot be parsed reliably (unterminated quote, heredoc without its end line, unbalanced substitution, or any internal error), the guard keeps today's decision for that command. It does not fall back to allow.
- `tool_name: "PowerShell"` uses PowerShell quoting (backtick escapes, `\` is literal, `''` inside single quotes); any other `tool_name` uses Bash quoting.
- Decisions and reason texts for denied and asked commands stay the same as today; only the set of matched commands changes.
- The 2-second limit in AC8 exists because a slow or timed-out hook may let the tool call through, which would be a false negative.

## Answers
- Security priority -> never let a real dangerous command through; false negatives are worse than false positives.
- First lane-S attempt (branch `18-guard-mention-only`) -> used only to complete the criteria (runner + `sh -c` forms, PowerShell quoting, `format`/`diskpart` filename mentions); its code is not reused.
- #19 and #20 -> separate issues, out of scope, must not get worse.
- Tests -> Node's built-in `node --test`, no dependencies, in `hooks/guard.test.js`.
