# Plan #19: Guard misses git force-push and hard reset when global options come first

## Reproduction
1. Send the guard hook a Bash tool call whose command is `git push --force origin feature`: the hook answers `ask` ("Force push rewrites remote history ...").
2. Send it `git -C ../repo push --force origin feature`: the hook says nothing and the command runs without a prompt.
3. Do the same with `git reset --hard` (answers `ask`) and `git -C ../repo reset --hard` (no answer, so no prompt).
4. The same gap shows up with `-c key=val`, `--git-dir=...`, `--work-tree=...` and `--no-pager` between `git` and the subcommand.

## Expected
Global git options between `git` and the subcommand do not change the guard's decision. A command with them gets the same decision and reason as the same command without them. When in doubt the guard asks: a prompt that was not needed is acceptable, a dangerous command that gets through without one is not.

## Actual
The guard only recognizes a git subcommand that comes right after `git`. Any global option in between hides the subcommand, so force push, hard reset and the other git ask rules let the command through with no prompt.

## Scope
- Global options in front of the subcommand no longer hide it from the git ask rules: `-C <dir>`, `-c <key>=<value>`, `--git-dir=<path>` / `--git-dir <path>`, `--work-tree=<path>` / `--work-tree <path>`, `--no-pager`, and any combination of them.
- This covers both force-push spellings (`--force`, `-f`), `reset --hard`, and the other existing git ask rules (push to main/master, `clean -f`, `branch -D`, `checkout .` / `restore .`).
- `--force-with-lease` keeps today's decision, with or without global options.
- Commands that do not prompt today without global options still do not prompt with them.

## Out of scope
- The deny rules (drive and home wipes, disk formatting, fork bomb).
- How the guard splits a command line into segments (that is #18). These criteria only describe commands going in and decisions coming out, so they still hold once #18 is merged.
- New ask rules, or changes to the reason texts of existing rules.

## Acceptance criteria
- **AC1** (regression) Given the guard hook, when it gets the command `git -C ../repo push --force origin feature`, then it answers `ask` with the same reason it gives for `git push --force origin feature`. The same holds for `git -C ../repo push -f origin feature`.
- **AC2** (regression) Given the guard hook, when it gets `git -C ../repo reset --hard` or `git -C ../repo reset --hard HEAD~1`, then it answers `ask` with the same reason it gives for `git reset --hard`.
- **AC3** Given the guard hook, when it gets `git -c core.editor=vim push --force origin feature` or `git -c user.name=x reset --hard`, then it answers `ask` for each, with the same reason as the form without `-c`.
- **AC4** Given the guard hook, when it gets `git --git-dir=../repo/.git push -f origin feature`, `git --git-dir ../repo/.git push -f origin feature` or `git --git-dir=../repo/.git reset --hard`, then it answers `ask` for each.
- **AC5** Given the guard hook, when it gets `git --work-tree=../repo reset --hard`, `git --work-tree ../repo reset --hard` or `git --work-tree=../repo push --force origin feature`, then it answers `ask` for each.
- **AC6** Given the guard hook, when it gets `git --no-pager push --force origin feature` or `git --no-pager reset --hard`, then it answers `ask` for each.
- **AC7** Given the guard hook, when it gets any of these, then it answers `ask` for each:
  - `git --no-pager -C "../my repo" -c core.pager=less --git-dir=.git --work-tree=. push -f origin feature` (several options, quoted path with a space)
  - `git -C status reset --hard` (an option value that is also a git subcommand name)
  - `git status && git -C ../repo reset --hard` (the risky part is the second command in a chain)
- **AC8** Given the guard hook, when it gets `git push --force-with-lease origin feature` and then `git -C ../repo -c core.pager=less push --force-with-lease origin feature`, then both get the same decision, which is the decision the guard gives `git push --force-with-lease origin feature` today: no prompt.
- **AC9** Given the guard hook, when it gets `git -C ../repo push origin main`, `git -C ../repo clean -fd`, `git -C ../repo branch -D old` or `git -C ../repo checkout .`, then it answers `ask` for each, with the same reason as the form without `-C`.
- **AC10** Given the guard hook, when it gets `git -C ../repo status`, `git -c core.pager=less log`, `git --no-pager -C ../repo reset --soft HEAD~1` or `git --git-dir=.git push origin feature`, then it gives no decision for any of them, so the command runs without a prompt, as it does today without the options.

## Assumptions
- Other git global options (for example `-p`, `--paginate`, `-P`, `--bare`, `--namespace=<x>`, `--config-env=<x>`, `--exec-path=<x>`, `--literal-pathspecs`) get the same treatment: they do not hide the subcommand. They have no criterion of their own. If it is unclear whether a token in front of the subcommand is an option or the subcommand itself, the guard asks rather than letting the command through.
- "Same decision" covers both the decision (`ask` or none) and the reason text the guard shows.
- The criteria are checked by automated tests that feed tool-call payloads to the hook and run with `node --test`, in the same test suite that #18 adds.
- The criteria only name commands and decisions, never how the guard reads a command line, so they apply whether #18 is merged before or after this item.

## Answers
- Risk stance -> false negatives are worse than false positives; never let a real dangerous command through.
- Interaction with #18 -> criteria describe behavior only (command in, decision out) so they hold on top of #18's segment rewrite and test file.
- Coverage -> at least `-C <dir>`, `-c key=val`, `--git-dir=`, `--work-tree=`, `--no-pager`, combinations, `--force` and `-f`, `--force-with-lease` keeps today's decision, and `reset --hard`.
- Test runner -> `node --test`.
