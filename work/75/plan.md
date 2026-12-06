# Plan #75: Guard: remaining missed deletes (dd line continuation, $HOME\, C:\*.*, loop body, #73 edge forms, $env:HOME)

## Reproduction
1. Send the guard a Bash command `dd if=/dev/zero bs=1M \` + newline + `of=/dev/sda`.
2. Send the guard a PowerShell command `Remove-Item -Recurse -Force $HOME\`, then `Remove-Item -Recurse -Force C:\*.*`, then `Remove-Item -Recurse -Force $env:HOME`.
3. Send the guard a Bash command `find / -print | while read f; do rm -rf "$f"; done`.
4. Send the guard a Bash command `grep -rlE '(foo)?' . | xargs rm -rf`, then `grep -rl -f pats . | xargs rm -rf`.

## Expected
Each command is denied: each one overwrites a disk device or wipes a root, a home folder, a drive root or the whole current folder. The everyday forms that are allowed today (filtered find/grep/Get-ChildItem cleanups, deletes of a named subfolder, dd to a file) stay allowed.

## Actual
All of them are allowed. The dd check stops at the end of a line, so a backslash continuation hides the `of=/dev/` part. A home folder spelled with a trailing `\` (or `/`), `$env:HOME`, and a drive root followed by `*.*` are not read as targets. The pipe carry ends at the first `;` or newline inside a loop body. Since #73, some grep patterns that match everything still count as a filter, and a grep pattern given attached to its option (`--regexp=''`, `-e''`), as an empty quote after `-e`, or from a pattern file (`-f`) is not seen, so the next operand is taken as the pattern.

## Scope
- dd: a dd command split over lines with a trailing backslash is judged as one line for the disk-device check.
- Home folder spellings with a trailing separator are targets: `$HOME\`, `${HOME}\`, and the same-meaning variants `$HOME/`, `${HOME}/`, `~\`, `$env:USERPROFILE\`, `$env:HOMEDRIVE\`.
- `$env:HOME` and `${env:HOME}` (with or without a trailing `\` or `/`) are targets.
- A drive root followed by `*.*` (`C:\*.*`, `C:/*.*`, any letter or case) is a drive-root target.
- Loop body: a pipe into a Bash `while read` loop hands its target to every delete in the loop body (up to `done`), on one line or over several lines. A filtered `.` is honored there the same way it is for `| xargs rm`.
- Regex patterns: in a grep pattern, a pattern that contains `(` or `{` is no filter, and a bracket class followed by `*` or `?` does not count toward a filter.
- grep pattern slot: a pattern attached to its option (`--regexp=...`, `-e...`) is read as the pattern; an empty quote right after `-e` is an empty pattern; a pattern file (`-f`, `--file`) means no filter.
- The #73 known-limit row for the loop body changes from allow to deny, with a note saying why.
- `stage.del` forms are recorded as a known limit (see Assumptions), not fixed here.
- No command that the guard denies today becomes allowed, and the new checks keep the 500 KB timing limit.

## Out of scope
- Fixing the `stage.del` forms (any delete word in a pipeline stage marks it as the delete stage). Recorded as a known limit; needs a follow-up issue (see Findings).
- The git ask rules; #78 changes them in parallel.
- New delete words or switches (for example cmd `del /s /q`), loops that are not fed by a pipe, and wildcard paths under a home folder or the current folder (see Findings).
- PowerShell loop forms (`ForEach-Object { ... }`, `foreach (...)`): braces and parentheses already make the text unclean, so these already deny; no change.
- dd split with a PowerShell backtick continuation.

## Findings
- `rm -rf ~/*`, `rm -rf $HOME/*`, `Remove-Item -Recurse -Force $HOME\*` and `rm -rf ./*` are allowed today: only `*` and `/*` are wildcard targets, so the contents of the home or current folder can be wiped without a deny.
- `for f in /*; do rm -rf "$f"; done` is allowed today: a loop over a root glob is not piped, so no carry reaches the rm; it wipes the root.
- cmd `del /s /q C:\*.*` (for example `cmd /c del /s /q C:\*.*`) is allowed today: `del` is only read with PowerShell `-Recurse`/`-Force` switches, so cmd's `/s /q` do not complete the run; it deletes every file on the drive. Adding `C:\*.*` as a drive root (this issue) does not close it.
- `$env:SystemDrive` (and `$env:SystemDrive\`) is not a target; it names the system drive root, like `$env:HOMEDRIVE`.
- Follow-up needed for the `stage.del` known limit: `find . -name x | xargs dirname rm | xargs rm -rf` and `Get-ChildItem . -Recurse -Include *.tmp | Select-Object -ExpandProperty Directory -OutVariable del | Remove-Item -Recurse -Force` were denied before #73 and are allowed now; closing them needs the guard to tell a stage's command word from its arguments.

## Acceptance criteria
- **AC1** (regression) Given the guard, when it checks each of these Bash commands, then the decision is deny: `find / -print | while read f; do rm -rf "$f"; done`, `find ~ -print | while IFS= read -r f; do echo "$f"; rm -rf "$f"; done`, and `find / -print |` + newline + `while read f` + newline + `do` + newline + `  rm -rf "$f"` + newline + `done`; and the #73 known-limit row for the first command now asserts deny with a note saying why it moved.
- **AC2** Given the guard, when it checks Bash `find . -name '*.bak' | while read f; do rm -rf "$f"; done` and `echo build | while read f; do rm -rf "$f"; done`, then the decision is allow for both.
- **AC3** Given the guard, when it checks each of these Bash commands, then the decision is deny: `dd if=/dev/zero bs=1M \` + newline + `of=/dev/sda`, `sudo dd if=img.iso \` + newline + `  of=/dev/sdb bs=4M`, `dd \` + newline + `if=/dev/zero \` + newline + `of=/dev/sda`, and `dd if=/dev/zero bs=1M \` + CRLF + `of=/dev/sda`.
- **AC4** Given the guard, when it checks Bash `dd if=/dev/zero of=disk.img bs=1M \` + newline + `count=10`, and the existing row `dd if=x` + newline + `of=/dev/sda` (no backslash), then the decision is allow for both.
- **AC5** Given the guard and a PowerShell command, when it checks `Remove-Item -Recurse -Force` followed by each of `$HOME\`, `${HOME}\`, `$HOME/`, `~\`, `$env:USERPROFILE\`, `$env:HOMEDRIVE\`, `$env:HOME`, `${env:HOME}`, `$env:HOME\`, `C:\*.*`, `C:/*.*`, `d:\*.*`, and `Get-ChildItem $env:HOME -Recurse -Include *.tmp | Remove-Item -Recurse -Force`, then the decision is deny for each; and given Bash `rm -rf $HOME/`, `rm -rf ${HOME}/` and `rm -rf "$HOME/"`, the decision is deny for each.
- **AC6** Given the guard, when it checks PowerShell `Remove-Item -Recurse -Force` followed by each of `$HOME\build`, `${HOME}\build`, `~\build`, `$env:HOME\build`, `C:\build\*.*`, and the existing rows `Set-Location ${env:HOME}; Remove-Item -Recurse -Force .\obj` (PowerShell) and `rm -rf ${HOME}/build` (Bash), then the decision is allow for each.
- **AC7** Given the guard, when it checks Bash `grep -rlE '(foo)?' . | xargs rm -rf`, `grep -rlE 'x{0,}' . | xargs rm -rf`, `grep -rl '[a]*x*' . | xargs rm -rf` and `grep -rl 'x*[ab]*' . | xargs rm -rf`, then the decision is deny for each; and for `grep -rl foo . | xargs rm -rf` and `grep -rl 'foo[0-9]' . | xargs rm -rf` the decision is allow.
- **AC8** Given the guard, when it checks Bash `grep -rl --regexp='' foo . | xargs rm -rf`, `grep -rl --regexp= foo . | xargs rm -rf`, `grep -rl -e'' foo . | xargs rm -rf`, `grep -rl -e '' src . | xargs rm -rf`, `grep -rl -f pats . | xargs rm -rf` and `grep -rl --file=pats . | xargs rm -rf`, then the decision is deny for each; and for `grep -rl -e foo . | xargs rm -rf` and `grep -rl --regexp=foo . | xargs rm -rf` the decision is allow.
- **AC9** Given the guard, when it checks Bash `find . -name x | xargs dirname rm | xargs rm -rf` and PowerShell `Get-ChildItem . -Recurse -Include *.tmp | Select-Object -ExpandProperty Directory -OutVariable del | Remove-Item -Recurse -Force`, then the decision is allow for both, and each test row is labelled as a known limit that points to the follow-up issue.
- **AC10** Given the full guard test suite after the change, when it runs, then every test passes; every command that a deny row listed before this change still denies; every command that an allow row listed still allows, except the loop-body row (AC1); and a 500 KB timed row for each new check (dd continuation, loop body, home with trailing separator, attached grep pattern) gives its expected decision in under 2 s, the suite's existing limit.

## Assumptions
- `stage.del` is scoped out: the issue itself says it needs a command-word model, a larger change than the rest, and both forms need a contrived extra word. It gets known-limit rows (AC9) and a follow-up issue (see Findings). Overrule to bring it into scope.
- The home-with-trailing-separator rule is widened from the two listed spellings (`$HOME\`, `${HOME}\`) to the same-meaning spellings in AC5 (`/` twins, `~\`, `$env:USERPROFILE\`, `$env:HOMEDRIVE\`), because a fix for one separator only would leave the twin open. Overrule to keep only the listed forms.
- `$env:HOME` is a target in both Bash and PowerShell text, as `$env:USERPROFILE` is today.
- `C:\*.*` counts as a drive root for every delete kind, including cmd `rd /s` (a false deny there is harmless, fail closed).
- A backslash followed by CRLF counts as a continuation for the dd check (fail closed), matching how the guard already treats CRLF as a newline.
- Loop body: only `while` loops fed by a pipe are required. A delete after the loop's `done` may be denied or allowed (fail closed is acceptable); no row either way. Other piped loop forms (`until`, `select`) are not required.
- The regex rule (patterns with `(` or `{`, starred bracket classes) may also apply to find `-regex` patterns, which share the regex check today; no row is required for find. As a result some real filters deny, for example `grep -rlE 'foo(bar)?' . | xargs rm -rf`; this is an accepted false deny (fail closed).
- Any `-f`/`--file` pattern file means no filter, even with other `-e` patterns (an empty line in the file matches everything).
- Attached grep values are read only to find more no-filter patterns. A command denied today, such as `grep -rl -efoo . | xargs rm -rf`, stays denied (no deny turns into an allow).
- "No existing allow row changes" (issue Done when) is read as: no allow row changes except the #73 loop-body known-limit row, which the issue comment asks to close.
- The dd check is part of the guard's deny list, not the git rules, so it does not overlap with #78.

## Knowledge candidates
- disk-device check (dd rule): a `dd` word followed on the same line by `of=/dev/` denies as "Overwriting a disk device" (seen: guard deny list, ddWritesDevice).
- target: a word the delete scan treats as a root, home, drive root, wildcard or current folder (`/`, `~`, `$HOME`, `*`, `.`, `..`, `$env:USERPROFILE`, `$env:HOMEDRIVE`, drive roots) (seen: guard TARGETS, isDriveRoot).
- filtered dot / pending filtered dot: a `.` that a filter narrows in a find, grep -l or Get-ChildItem stage; it is not handed on as a target, but becomes one if a stage without a delete word sits between it and the delete (seen: guard deleteDeny, #73).
- delete stage (`stage.del`): a pipeline stage that holds any delete word; a pending filtered dot is not turned into a target there (seen: guard deleteDeny, #73 review).
- pattern slot: the grep word read as the search pattern (`-e`/`--regexp` value or first operand); it decides whether a grep -l stage filters (seen: guard markStageWord).
- known limit: a test row that asserts the current (unwanted) decision and points to the issue that tracks the gap (seen: #73 plan AC9, this plan AC9).
