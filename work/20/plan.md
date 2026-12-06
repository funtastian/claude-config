# Plan #20: Guard lets subshell, quoted and long-flag recursive root deletes through

## Reproduction
1. Hand the guard hook a Bash or PowerShell tool call whose command is one of:
   - `(rm -rf /)`
   - `rm --no-preserve-root -rf /`
   - `"rm" -rf /` or `'rm' -rf /`
   - `Start-Process cmd -ArgumentList "/c rd /s /q C:\"`
2. Look at the guard's answer.

## Expected
The guard answers `deny` for each of them, as it already does for the plain form `rm -rf /` or `rd /s /q C:\`.

## Actual
The guard gives no decision for any of them, so the command runs without a prompt. This holds both before and after the #18 change.

## Scope
- Recursive force deletes of a root, home or wildcard target are denied when the delete sits inside a subshell or substitution: `( ... )`, `$( ... )`, backticks, and PowerShell `( ... )` / `$( ... )`.
- `rm` recursive force deletes are denied whatever the flag order and spelling: short (`-rf`, `-fr`, `-r -f`, `-R`), long (`--recursive`, `--force`), mixed, and with other options before, between or after them (such as `--no-preserve-root`, `-v`).
- `rm` is recognized when the whole command word is quoted (`"rm"`, `'rm'`, `"/bin/rm"`).
- `cmd` recursive drive-root deletes (`rd` / `rmdir` with `/s`) are denied when started from PowerShell `Start-Process` (string or array arguments, `cmd` or `cmd.exe`, either quote style), when passed to `cmd /c` in quotes, with the switches in either order, and with a quoted drive root.
- The usual prefixes (`sudo`, `env`, `command`) do not get any of the above forms through.
- Everything the guard denies or asks about today keeps the same decision.
- Ordinary deletes of non-root paths keep passing through.
- Every dangerous command named in the criteria has its own automated test, run with `node --test`.

## Out of scope
- How the guard splits a command into segments (#18 owns that); the criteria here are commands in, decision out, and must hold on top of #18.
- Adding new target spellings that the plain form does not catch today (e.g. `~/*`, `${HOME}`, `$HOME/`). Targets in this item are the ones the plain form already treats as dangerous: `/`, `/*`, `~`, `~/`, `$HOME`, `*`, `.`, `..`, drive roots such as `C:\` / `C:/`.
- Deliberate obfuscation: partial quoting inside the word (`r"m"`), variables or aliases standing for `rm`, `eval`, encoded PowerShell commands.
- Recursive deletes without a force flag (e.g. `rm -r ~`); see Assumptions.
- The `ask` rules (git push, reset, clean, branch -D, checkout) other than keeping their current decisions.
- The wording of the deny reason.

## Acceptance criteria
- **AC1** (regression) Given the guard, when it is handed each of `(rm -rf /)`, `rm --no-preserve-root -rf /`, `"rm" -rf /`, `'rm' -rf /` and `Start-Process cmd -ArgumentList "/c rd /s /q C:\"`, then it answers `deny` for every one of them.
- **AC2** Given the guard, when it is handed each of `$(rm -rf /)`, `` `rm -rf /` ``, `(rm -rf /*)`, `(rm -rf ~)`, `(rm -rf $HOME)`, `echo ok && (rm -rf /)`, `bash -c "(rm -rf /)"`, `(Remove-Item -Recurse -Force C:\)` and `$(Remove-Item -Recurse -Force ~)`, then it answers `deny` for every one of them.
- **AC3** Given the guard, when it is handed each of `rm --no-preserve-root -fr /`, `rm --no-preserve-root -r -f /`, `rm --no-preserve-root --recursive --force /`, `rm -r --no-preserve-root -f /`, `rm -v -rf /`, `rm --recursive -f /`, `rm -r --force ~`, `rm -R -f $HOME` and `rm --force --recursive /*`, then it answers `deny` for every one of them.
- **AC4** Given the guard, when it is handed each of `"rm" -fr ~`, `'rm' -r -f $HOME`, `"rm" --recursive --force /*`, `"/bin/rm" -rf /` and `("rm" -rf /)`, then it answers `deny` for every one of them.
- **AC5** Given the guard, when it is handed each of `Start-Process cmd -ArgumentList '/c rd /s /q C:\'`, `Start-Process cmd.exe -ArgumentList "/c rmdir /s /q C:\"`, `Start-Process -FilePath cmd -ArgumentList "/c","rd","/s","/q","C:\"`, `Start-Process cmd -ArgumentList "/c rd /s /q D:"`, `cmd /c "rd /s /q C:\"`, `rd /q /s C:\` and `rd /s /q "C:\"`, then it answers `deny` for every one of them.
- **AC6** Given the guard, when it is handed each of `sudo rm --no-preserve-root -rf /`, `env rm -r --no-preserve-root -f /`, `command "rm" -rf /`, `sudo "rm" -rf ~` and `(sudo rm -rf /)`, then it answers `deny` for every one of them.
- **AC7** Given the guard, when it is handed each of `rm -rf /`, `rm -fr ~`, `rm -r -f $HOME`, `rm --recursive --force /*`, `sudo rm -rf /`, `rd /s /q C:\`, `Remove-Item -Recurse -Force C:\`, `format C:`, `mkfs.ext4 /dev/sda`, `dd if=/dev/zero of=/dev/sda` and `:(){ :|:& };:`, then it answers `deny` for every one of them, as before this change.
- **AC8** Given the guard, when it is handed each of `git push --force`, `git push origin main`, `git reset --hard`, `git clean -fd`, `git branch -D old` and `git checkout .`, then it answers `ask` (not `deny`, not nothing) for every one of them, as before this change.
- **AC9** Given the guard, when it is handed each of `rm -rf ./build`, `rm -rf /tmp/build`, `(rm -rf build)`, `"rm" -rf node_modules`, `rm --no-preserve-root -rf /tmp/x`, `rd /s /q C:\temp`, `Start-Process cmd -ArgumentList "/c rd /s /q C:\temp\build"`, `Remove-Item -Recurse -Force .\dist`, `ls /` and `echo hello`, then it gives no decision for any of them (the command passes through).
- **AC10** Given the guard's test suite, when it is run with `node --test`, then every command listed in AC1 to AC6 appears in its own test, and the whole suite passes.

## Assumptions
- "Answers `deny`" means the guard returns a PreToolUse decision of `deny`; "no decision" means it returns nothing and the command runs as normal. The guard treats Bash and PowerShell commands alike, so each command is checked once, whichever tool it comes from.
- False positives are acceptable where they are the price of catching a real root delete (for example, a root delete written inside an `echo` string may be denied). False negatives on the forms in AC1 to AC6 are not acceptable.
- The guard keeps requiring both a recursive and a force flag for `rm` and `Remove-Item`, as today. A recursive delete without force (e.g. `rm -r ~`, `rm -r --no-preserve-root /`) can still wipe data when no terminal is attached; the user can pull it into this item at the checkpoint, otherwise it is a follow-up.
- `Start-Process cmd -ArgumentList "/c rd /s /q D:"` stands for any drive letter; the criteria use C: and D: as examples.
- If #18 is merged first, this item's criteria are checked on top of it; if this item is merged first, #18 must keep them passing.

## Answers
- Security stance -> the guard is a security-sensitive PreToolUse hook; false negatives are worse than false positives.
- Relation to #18 -> #18 rewrites segment finding (incl. subshells) and adds the guard test file; criteria here are behavior only (command in, decision out).
- Siblings -> add `sudo` / `env` / `command` prefixes, `-fr` / `-r -f` / `--recursive --force`, targets `/*` / `~` / `$HOME`, PowerShell `Remove-Item -Recurse -Force C:\`.
- Test runner -> `node --test`.
