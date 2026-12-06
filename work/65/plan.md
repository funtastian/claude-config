# Plan #65: Guard: quadratic push rules and remaining git parse gaps

## Reproduction
Notation: `<newline>` stands for a real line break inside the command. Each command goes to the guard hook as a Bash tool call unless marked PowerShell.
1. Send 500 KB of `git push x ` repeated, followed by `--force`. The hook takes tens of seconds (200 KB already takes 7 to 9 s), so it can run past the 15 s hook timeout before it answers.
2. Send `git \<newline> push --force origin feature`. No decision, so the command runs without a prompt.
3. Send `git.exe push --force origin feature`. No decision.
4. Send `git "-C" ../repo reset --hard` or `git '--no-pager' reset --hard`. No decision.
5. Send `git -C $'a\'' reset --hard && echo don\'t`. No decision: the ANSI-C quote throws off the guard's quote count, so `reset --hard` is read as part of the option value.
6. Send `git log --grep "git -C it's"`. The guard asks "git command too complex to check", but nothing risky runs.
7. Send `git -C ../repo commit -m "never git push --force to main"`. The guard asks about a force push. The same message without `-C ../repo` gets no decision.

## Expected
A risky git command gets the same `ask` and reason no matter how it is spelled: with a line continuation, as `git.exe`, or with quoted global options. Every git rule answers well within the hook timeout on large hostile inputs. A git mention inside a quoted argument, and a commit message after `git -C <dir>`, no longer cause prompts. When in doubt the guard still asks: an unneeded prompt is acceptable, a dangerous command that gets through without one is not.

## Actual
Line continuations, `git.exe`, quoted option words and ANSI-C quoting each let a risky git command through with no prompt. The two push rules take time that grows with the square of the input length, so a large input can outlast the hook timeout. Two kinds of harmless text cause prompts: a "too complex" word inside a quoted git mention, and a commit message after global options.

## Scope
- S1: The push rules (force push, push to main/master) answer in under 2 s on 500 KB hostile inputs.
- S2: A line continuation anywhere in a git command (Bash `\<newline>`, PowerShell backtick plus newline) does not hide the subcommand or its risky arguments.
- S3: `git.exe` is treated like `git`.
- S4: A quoted global option word (`"..."`, `'...'`, and Bash `$'...'`) is read as an option, not as the subcommand. Bash ANSI-C quoting in an option value does not hide the subcommand that follows.
- S5: Two false positives are fixed: the "too complex" ask caused by a git mention inside a quoted argument, and the commit message after `git -C <dir> commit` being judged as a command.
- S6: Every other git rule (reset, clean, branch, checkout/restore), plus the forms in S2 to S5, also answers in under 2 s on 500 KB hostile inputs.
- S7: Every existing deny, ask and no-decision result keeps holding in both directions, apart from the fixes listed here.
- S8: Each case has its own test row with the intended decision.

## Out of scope
- Item 6 (reason order). With several risky git commands in one call, the reason comes from the first one in the text. The decision is the same either way, so under the no-bloat rule it gets no criterion and today's behavior stays.
- Item 7 (header comment does not list all ask rules). A comment is not behavior and cannot have a test row, so it is dropped under the no-bloat rule.
- The deny rules and the recursive-delete scan (#70 changes those in the same file and merges first). This plan only requires that their decisions stay the same.
- New ask rules, and changes to reason texts.
- Mentions of risky git commands inside quoted arguments of commands that are not text commands, e.g. `git log --grep "git push --force"`. These keep asking as they do today. Only the "too complex" ask from S5 changes.
- Obfuscation: variables or aliases standing for `git`, `eval`, and partial quoting inside a word.
- The gaps listed under Findings.

## Findings
- A quoted `git` command word is not matched: `"git" push --force` and `& "C:\Program Files\Git\cmd\git.exe" push --force` (the usual Windows path has a space, so it is quoted) get no prompt. This is a false negative of the same kind as S3.
- A quoted subcommand or subcommand option is not matched: `git "reset" --hard`, `git reset "--hard"` and `git push "--force" origin feature` get no prompt. This is a false negative.
- Some force-push spellings are not caught: `git push origin +feature` (a `+` refspec) and `git push -uf origin feature` (combined short flags) get no prompt. These rewrite remote history just like `--force`.

## Acceptance criteria
- **AC1** (regression) Given a Bash call whose command is 500 KB of `git push x ` repeated, followed by `--force`, when the guard judges it, then it answers `ask` with the force-push reason within 2 s.
- **AC2** Given each of these commands, when the guard judges it, then it answers `ask` with the same reason it gives the same command written on one line:
  - Bash: `git \<newline> push --force origin feature`, `git -C ../repo \<newline> reset --hard`, `git push origin \<newline>  --force`, `git push \<newline>  origin main`, `git reset \<newline>  --hard`
  - PowerShell: ``git `<newline> push --force origin feature``, ``git reset `<newline>  --hard``
- **AC3** Given each of `git.exe push --force origin feature`, `git.exe reset --hard`, `git.exe -C ../repo push origin main` and `git.exe branch -D old`, sent once as a Bash and once as a PowerShell call, when the guard judges it, then it answers `ask` with the same reason as the `git` form. `git.exe status` gets no decision.
- **AC4** Given each of `git "-C" ../repo reset --hard`, `git '--no-pager' reset --hard` and `git "--git-dir=../repo/.git" push --force origin feature` (as Bash and as PowerShell calls), and `git $'-C' ../repo reset --hard` (Bash), when the guard judges it, then it answers `ask` with the same reason as the form without global options.
- **AC5** Given the Bash commands `git -C $'a\'' reset --hard && echo don\'t` and `git -C $'a\'' reset --hard # it's`, when the guard judges each, then it answers `ask`.
- **AC6** Given `git log --grep "git -C it's"`, sent once as a Bash and once as a PowerShell call, when the guard judges it, then it gives no decision.
- **AC7** Given `git -C ../repo commit -m "never git push --force to main"`, when the guard judges it, then it gives no decision, the same as for `git commit -m "never git push --force to main"`.
- **AC8** Given each of these 500 KB inputs, sent once as a Bash and once as a PowerShell call, when the guard judges it, then it answers within 2 s with the stated decision:
  - `git push x ` repeated: no decision. The same followed by `--force`: `ask`. The same followed by `main`: `ask`. The same with a line break after each repeat: no decision.
  - `git reset x `, `git clean -x `, `git branch -d x `, `git checkout x ` and `git restore x `, each repeated: no decision.
  - `git.exe push x ` repeated, and `git "-C" x push y ` repeated: no decision.
  - `git \<newline> push x ` repeated (Bash) and ``git `<newline> push x `` repeated (PowerShell): no decision.
  - `git log --grep "git -C it's" ` repeated: no decision.
- **AC9** Given the guard's test suite as it stands after #70 is merged, when it runs, then every row that existed before this item passes with its decision unchanged. In addition:
  - `git -c core.editor=x commit -m "rm -rf / "` and `git -C "$(rm -rf /)" commit -m "x"` are answered `deny`.
  - `git -C ../repo commit -m "x" && git push origin main`, `sh -c "git -C \"a'b\" reset --hard"` and the PowerShell `git -C (Join-Path $HOME repo reset --hard` are answered `ask`.
  - `git push --force-with-lease origin feature` gets no decision.
- **AC10** Given the guard's test suite, when it is run with `node --test`, then every command named in AC1 to AC9 has its own test row with the decision stated there, and the whole suite passes.

## Assumptions
- The issue comment (`gh api repos/funtastian/claude-config/issues/65/comments`) could not be read in this dispatch because no shell was available. The plan rests on the issue body and the SM's answers. If the comment adds cases, fold them in with a `revise`.
- "Answers `ask`/`deny`" means the guard returns that PreToolUse decision. "No decision" means it returns nothing and the command runs normally. "Same reason" means the same reason text.
- Timings are measured on the whole hook process, as the existing timing tests do. 500 KB means 500 × 1024 characters, matching the existing timing tests.
- S5 is narrow. The guard must stop asking "too complex" for an unparseable word that only sits inside a quoted git mention (AC6). An unparseable word in a git command that really runs keeps asking (AC9).
- In front of `commit`, only global options that cannot start a program (`-C <dir>`, and likewise `--no-pager`, `--git-dir`, `--work-tree`) let the message be treated as text. `-c`, `--exec-path` and `--config-env` can start programs, so with them the original text is judged as today (AC9 keeps the `-c` row at `deny`). Only `-C` has a criterion.
- `git.exe` follows the same letter-case handling as `git`, including the lowercase-only `branch -D` rule.
- A Bash continuation written as backslash + CR + LF is not covered; only backslash + LF is.
- No existing test row is expected to change decision. If one would, it counts as a change and must be raised, not silently updated.

## Knowledge candidates
- text command: a command that only prints, searches or records its arguments (echo, cat, grep, printf, rg, `git commit`, `gh issue/pr create/edit/comment`). When every command in the call is one, its quoted arguments are masked before matching (seen: hooks/guard.js, isTextCommand).
- mention: text that only names a dangerous pattern without running it, for example inside a quoted argument of a text command (seen: hooks/guard.js header).
- "too complex to check": the guard's `ask` when a git command line cannot be parsed or has more than 12 global options (seen: hooks/guard.js, GIT_TOO_COMPLEX).
- fail closed: when the guard is unsure or hits an error, it keeps or tightens the decision, never loosens it to pass-through (seen: hooks/guard.js comments, #19/#20 plans).
- hook timeout: a guard call must answer within 15 s (seen: issue #65).

## Answers
- Security stance -> as in #19/#20/#70: false negatives are worse than false positives. Every existing deny/ask decision keeps holding in both directions (ask->deny and allow->deny count as changes), except the listed fixes.
- Performance -> every git rule answers in under 2 s on 500 KB hostile inputs.
- Items 6 and 7 -> give them a criterion only if worth it under the no-bloat rule. Both dropped (see Out of scope).
- #70 -> merges first and changes the delete rules in the same file. This item's criteria are behavior only.
