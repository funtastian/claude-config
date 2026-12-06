# Plan #78: Guard: git rules miss Unicode spaces and checkout -f / switch --discard-changes / stash drop

## Reproduction
1. Send the guard a Bash or PowerShell tool call with `git -C x` + NBSP (U+00A0) + `reset --hard`, or `git --no-pager` + NBSP + `reset --hard`.
2. Send `git checkout -f main`, `git checkout --force main`, `git switch --discard-changes main`, `git switch -f main`, `git stash drop`, `git stash clear`.
3. Send `git clean src -f`, `git clean -d src -f`.
4. Send `git restore --work --staged a.js`, `git restore --worktr -S a.js`, `git restore --pathspec-from-file=list.txt`.
5. Spawn the hook with `git clean` + 100000 NBSP characters + `-f` (the input spans several stdin chunks).
6. Send `git restore \` + newline + `--staged a.js` on the Bash tool.

## Expected
Steps 1 to 5: the guard asks before the command runs, on both tools. Step 6: no decision (it only unstages, as `git restore --staged a.js` does).

## Actual
Steps 1 to 5: no decision; the command runs without a prompt and can throw away uncommitted work, untracked files or stashes. Step 6: the guard asks (a false ask, fail closed).

## Scope
- Unicode spaces (the ones PowerShell's tokenizer reads as word breaks, e.g. U+00A0, U+2003, U+3000, U+FEFF) separate words everywhere in the git rules, including between a global option (or its value) and the subcommand.
- `git checkout -f` / `--force` asks, with or without a branch or commit, and wherever the flag stands among the arguments.
- `git switch --discard-changes` / `-f` / `--force` asks (`--force` is git's documented alias of `-f`).
- `git stash drop` (with or without a stash name) and `git stash clear` ask.
- `git clean` asks when a force flag follows a path (git reads options after paths).
- `git restore` treats any abbreviation of `--worktree` that git accepts (`--w` up to `--worktree`) as `--worktree`.
- `git restore --pathspec-from-file` (with `=value` or a separate value) counts as naming paths, so it asks unless the call is staged-only.
- A multi-byte character in the hook input keeps its meaning even when it is split across a stdin chunk boundary.
- `git restore \` + newline + `--staged a.js` on Bash is read as the staged-only command it is (no decision).
- Everyday git commands stay allowed, and no existing test row changes its decision.

## Out of scope
- The recursive delete scan (#73 changes it in parallel); this issue changes only the git rules and the input reading.
- Abbreviations of `--staged` (`--sta`): recognising them would turn a current ask into an allow.
- `git checkout --pathspec-from-file`, `git switch -C` / `git checkout -B` (see Findings).
- Changing the wording of any existing reason text.

## Findings
- `git checkout --pathspec-from-file=list.txt` (and `git checkout HEAD --pathspec-from-file=...`) discards local changes to the listed files but gets no decision today; same gap as the restore form in this issue.
- `git switch -C <branch>` / `git checkout -B <branch>` reset an existing branch and can leave commits unreferenced; no decision today.

## Acceptance criteria
- **AC1** (regression) Given the Bash tool and, separately, the PowerShell tool, when the guard receives `git -C x` + S + `reset --hard` or `git --no-pager` + S + `reset --hard`, for each S in U+00A0, U+2003, U+3000, U+FEFF, then it asks with the same reason as `git reset --hard`; and `git stash` + U+00A0 + `drop` and `git checkout` + U+00A0 + `-f main` ask as their plain-space forms do.
- **AC2** Given either tool, when the guard receives `git checkout -f`, `git checkout -f main`, `git checkout --force main`, `git checkout main -f` or `git -C x checkout -f main`, then it asks and the reason contains "local changes".
- **AC3** Given either tool, when the guard receives `git switch --discard-changes main`, `git switch -f main`, `git switch --force main` or `git switch main --discard-changes`, then it asks and the reason contains "local changes".
- **AC4** Given either tool, when the guard receives `git stash drop`, `git stash drop 1`, `git stash clear` or `git -C x stash drop`, then it asks and the reason contains "stash".
- **AC5** Given either tool, when the guard receives `git clean src -f`, `git clean -d src -f` or `git clean src --force`, then it asks with the same reason as `git clean -f`.
- **AC6** Given either tool, when the guard receives `git restore --work --staged a.js`, `git restore --worktr -S a.js` or `git restore --w --staged a.js`, then it asks and the reason contains "local changes".
- **AC7** Given either tool, when the guard receives `git restore --pathspec-from-file=list.txt` or `git restore --source=HEAD --pathspec-from-file=list.txt`, then it asks and the reason contains "local changes".
- **AC8** Given the hook is spawned as a separate process on either tool, when its input is `git clean` + 100000 U+00A0 characters + `-f`, then it asks with the same reason as `git clean -f`.
- **AC9** Given either tool, when the guard receives any of `git checkout main`, `git checkout -b fix-login`, `git switch main`, `git switch -c feature`, `git stash`, `git stash pop`, `git stash list`, `git stash apply`, `git stash show`, `git clean -n`, `git clean -n src`, `git restore --staged a.js`, `git restore --staged --pathspec-from-file=list.txt`, or `git -C x` + U+00A0 + `status`, then it gives no decision; and the whole existing guard test suite passes with no existing row edited or removed.
- **AC10** Given the Bash tool, when the guard receives `git restore \` + newline + `--staged a.js`, then it gives no decision; and `git restore \` + newline + `a.js` still asks with a reason containing "local changes".

## Assumptions
- SM defaults taken (no user round): ask on `git checkout -f`/`--force`, `git switch --discard-changes`/`-f`, `git stash drop`, `git stash clear`; plain `git checkout <branch>`, `git switch <branch>`, `git stash` and `git stash pop` stay without a decision; the stdin fix is in scope.
- `git switch --force` is included because git documents it as the long form of `-f`.
- Unambiguous abbreviations of the new long options (`--forc`, `--discard`, `--pathspec-fr`) may ask too; that only adds asks, so it is allowed but not required beyond AC6.
- A short flag group containing `f` (`git checkout -qf main`) may ask; not required.
- After `git clean <path>`, a `-f` on a later line or in a comment may ask (fail closed); keeping it quiet is allowed but not required.
- On Bash, a Unicode space is not a word break for the shell, so the AC1 forms there are harmless; asking on them anyway is accepted (fail closed, as the existing `git clean` + NBSP rows already do).
- AC10 is a usability nicety (SM: optional). If it cannot be met without weakening any ask in AC1 to AC9 or the existing suite, it is dropped and refiled rather than traded off.
- New reason texts only need the keywords named in the criteria; their exact wording is open.

## Knowledge candidates
- Guard decisions (deny / ask / no decision): the guard hook denies catastrophic commands, asks first on risky ones, and otherwise stays silent ("no decision", pass-through) (seen: hooks/guard.js header, guard.test.js `table` rows).
- Fail closed: anything the guard cannot parse or model gives an ask (or a whole-text scan), never a pass-through; a security rule of the guard (seen: hooks/guard.js comments, issue #78).
- Both tools: every guard rule is tested on the Bash tool and the PowerShell tool (seen: issue #78 "Done when", guard.test.js loops over `['Bash', PS]`).
- Text command / mention masking: when every command in a call only prints or records text (echo, grep, git commit -m ...), quoted arguments are masked before matching (seen: hooks/guard.js mention masking section).
- Same-reason row (`sameAsk`): a test row that must ask with exactly the reason of a reference command (seen: guard.test.js).
