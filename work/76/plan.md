# Plan #76: Guard: remaining git gaps (quote idiom, --force) / --force", git clean)

## Reproduction
1. Send the guard a Bash tool call with the command `bash -c 'git -C "it'"'"'s dir" reset --hard'`.
2. Send `git push origin x --force)` and `git push origin x --force"` (Bash and PowerShell).
3. Send `git clean --force`, `git clean -d --force`, `git clean -d -f`.
4. Send `cmd /c "git checkout ."` and `cmd /c "git restore -- ."`.
5. Send `git checkout -- src/a.js`, `git checkout HEAD -- src/a.js`, `git restore src/a.js`.

## Expected
Each command above makes Claude ask first (decision `ask`), the same way the plain forms `git reset --hard`, `git push --force`, `git clean -f` and `git checkout .` already do. Discarding local changes to named files (`git checkout -- <path>`, `git restore <path>` without `--staged`) asks too. Soft and mixed resets (`git reset HEAD~1`) still get no decision.

## Actual
Every command in steps 1 to 5 gets no decision (the guard prints nothing). The quote idiom makes the guard read the wrong word as the git subcommand; a force flag or a `.` directly followed by `)` or `"` is not seen as a whole word; `git clean` is only caught when its first option is a short flag group containing `f` (`-f`, `-fd`, `-fdx` already ask, contrary to the issue text); there is no rule for discarding changes to single files.

## Scope
- S1: The `'"'"'` quoting idiom inside `bash -c` no longer hides a risky git command.
- S2: A push force flag directly followed by `)` or `"` asks.
- S3: `git clean` with a force flag in long form, or after another option, asks.
- S4: `git checkout .` / `git restore -- .` with the `.` directly followed by `"` ask.
- S5: New rule: `git checkout` with `--` and a path (also with a commit before `--`) asks.
- S6: New rule: `git restore <path>` without `--staged` asks; the #65 timing row for `git restore x ` repeated becomes `git restore --staged x ` repeated (still no decision).
- S7: Decision recorded: no rule for soft/mixed `git reset HEAD~1`.
- S8: No regression: no current ask or deny becomes anything else; no allow row changes except the one timing row of S6.
- S9: The #65 test helpers `sameAskT`/`timedT` are folded into the shared `sameAsk`/`timedRun` (issue comment, #72 is merged).

## Out of scope
- Other git commands that discard work (see Findings).
- Changing any existing reason text.
- `git checkout <path>` without `--` (stays no decision, it cannot be told apart from a branch switch).

## Findings
- `git checkout -f <branch>` / `git checkout --force`, `git switch --discard-changes` / `git switch -f` discard local changes and get no decision; same risk class as `git checkout .`.
- `git stash drop` / `git stash clear` delete stashed work for good and get no decision.
- The issue says `git clean -f/-fd/-fdx` are not caught, but they already ask when the flag group is the first option after `clean`; the real gap is `--force` and a force flag after another option (covered by AC3).

## Acceptance criteria
- **AC1** (regression) Given the Bash tool, when the guard is sent `bash -c 'git -C "it'"'"'s dir" reset --hard'`, then the decision is `ask`.
- **AC2** Given the Bash tool and the PowerShell tool, when the guard is sent `git push origin x --force)` or `git push origin x --force"`, then the decision is `ask` with the same reason as `git push --force`; and when it is sent `git push origin x --force-with-lease)` or `git push origin x --force-with-lease"`, then there is no decision.
- **AC3** Given the Bash tool and the PowerShell tool, when the guard is sent `git clean --force`, `git clean -d --force` or `git clean -d -f`, then the decision is `ask` with the same reason as `git clean -f`; `git clean -f`, `git clean -fd` and `git clean -fdx` still ask with that reason, and `git clean -n` gets no decision.
- **AC4** Given the Bash tool and the PowerShell tool, when the guard is sent `cmd /c "git checkout ."` or `cmd /c "git restore -- ."`, then the decision is `ask` with the same reason as `git checkout .`.
- **AC5** Given the Bash tool and the PowerShell tool, when the guard is sent `git checkout -- src/a.js` or `git checkout HEAD -- src/a.js`, then the decision is `ask` and the reason contains `local changes`; `git checkout main`, `git checkout -b x` and `git checkout x` get no decision.
- **AC6** Given the Bash tool and the PowerShell tool, when the guard is sent `git restore src/a.js`, `git restore -- src/a.js`, `git restore --source=HEAD~1 src/a.js` or `git restore --staged --worktree src/a.js`, then the decision is `ask` and the reason contains `local changes`; `git restore --staged src/a.js` and `git restore -S src/a.js` get no decision.
- **AC7** Given the Bash tool and the PowerShell tool and the #65 timing size, when the guard is sent `git restore --staged x ` repeated, then there is no decision within 2000 ms; and when it is sent `git restore x ` repeated or `git checkout -- x ` repeated, then the decision is `ask` within 2000 ms.
- **AC8** Given the Bash tool, when the guard is sent `git reset HEAD~1`, `git reset --soft HEAD~1` or `git reset --mixed HEAD~1`, then there is no decision; `git reset --hard HEAD~1` still asks.
- **AC9** Given the test suite as it was before this change, with only the S6 timing row rewritten, when it is run against the changed guard, then every row passes (no ask, deny or allow row changed decision).
- **AC10** Given the changed test suite, when it is searched for `sameAskT` and `timedT`, then neither name is found; every row that used them still runs through `sameAsk`/`timedRun`, and the full suite passes.

## Assumptions
- AC1 accepts any ask reason (the `git reset --hard` reason or the "too complex to check" reason); only the decision is checked.
- A short force flag directly followed by `)` or `"` (`-f)`, `-f"`) and a `.` followed by `)` are treated the same as their `--force` / `."` counterparts; rows for them are welcome but not required.
- `-S` counts as `--staged`; `--staged` together with `--worktree` (or `-W`) still discards working changes and so asks.
- `git restore` with any option other than `--staged`/`-S` (for example `--source`, `-p`) and a path asks.
- The reason for the new checkout/restore path rules is a new text that contains `local changes` (for example "Discarding local changes to files"); the existing "Discarding all local changes" reason is kept for the `.` forms.
- `git clean -n -f` (dry run plus force) may ask; this is accepted as it changes no allow row.
- The decision not to add a rule for soft/mixed `git reset HEAD~1` is recorded here; the SM records it on the issue. Reason: it keeps all changes in the working tree, nothing is lost.

## Knowledge candidates
- ask / deny / no decision: the guard's three outcomes; the test suite calls "no decision" `allow` (empty output, exit 0) (seen: guard test helpers `decisionOf`, `table`).
- Text command: a command that only prints, searches or records its arguments (echo, cat, grep, git commit, gh issue/pr create...); when every command in a call is one, quoted arguments are masked before matching (seen: guard mention masking).
- Quoted git mention: a `git ...` inside a quoted word of clean text is read only up to its closing quote (seen: guard git scan).
- Fail closed: text the guard cannot parse is judged as a whole or asks, never passes (seen: guard header comments).
- #65 timing row: a unit repeated to a large size must be decided in under 2000 ms (seen: #65 block of the guard tests).

## Answers
- Q1 ask on `git checkout` with `--` and a path? -> Yes, including `git checkout HEAD -- <path>`; `git checkout main` / `git checkout x` stay no decision.
- Q2 `git restore <path>`? -> (a) ask without `--staged`; rewrite the #65 timing row to `git restore --staged x ` repeated (still no decision).
- Q3 rule for soft/mixed `git reset HEAD~1`? -> No rule; record the decision in plan.md (the SM records it on the issue).
- Context -> no current ask may become an allow.
