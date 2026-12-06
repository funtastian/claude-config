# Plan #86: Guard: git options after redirections, git clean argument reach, quoted options in other git rules

## Reproduction
1. Send the guard a Bash or PowerShell tool call with `git checkout main a.js 2>x -f` or `git checkout main 2>x a.js -f`.
2. Send `git clean -n src`, a newline, then `tail -f log` (one tool call).
3. Send `git clean "-f"`, `git reset "--hard"`, `git branch "-D" x`, `git checkout "."`, `git switch "--discard-changes" main`, `git stash "drop"`, `git push "--force" origin feature` or `git restore --staged "--worktree" a.js`.
4. Send `git reset -q --hard` or `git reset HEAD~1 --hard`.

## Expected
Steps 1, 3 and 4: the guard asks before the command runs, on both tools, with the reason of the matching git rule. Step 2: no decision, because the `-f` belongs to `tail`, not to `git clean`.

## Actual
Steps 1, 3 and 4: no decision, so the command runs without a prompt and can discard local changes, delete untracked files, force-delete a branch, drop a stash or force-push. Step 2: the guard asks "git clean -f permanently deletes untracked files" (a false ask), because clean's reader looks past the newline into the next command.

## Scope
- One shared end of a git subcommand's own arguments for `checkout`, `clean`, `restore` and `switch`: a redirection (`>x`, `2>x`, `2> x`, `<x`, `2>&1`) does not end the arguments; words after it are still read.
- `git clean`'s arguments end at that shared end: a force flag in a later line, a later command or a comment no longer makes `git clean` ask.
- `git clean` still asks for a force flag anywhere in its own arguments, including after a path or a redirection.
- Fully quoted option words (the whole word in one pair of double or single quotes) are read as the option they spell in the `clean`, `reset`, `branch -D`, `checkout .`, `restore`, `switch --discard-changes`, `stash drop/clear` and push force rules.
- The reset rule reads `--hard`, `--merge` and `--keep` anywhere in reset's own arguments; soft and mixed resets stay without a decision.
- Everyday git commands and the quoted forms of safe options stay without a decision; no existing test row changes.
- Long inputs (500 KB) still reach their decision within the existing time limit.
- No ask turns into no decision, except `git clean` calls whose every force token lies after the end of clean's own arguments.

## Out of scope
- Partly quoted option words (`-"f"`, `"-"f`, `--"hard"`), Bash `$'-f'` and PowerShell backtick escapes inside option words (see Findings).
- Unambiguous abbreviations of reset's long options (`--har`, `--merg`).
- `git checkout <commit> <path>` without `--` and without a force flag (#84 Findings).
- The push rules' reach to the end of the line (see Findings).
- Changing the wording of any existing reason text.
- The recursive delete scan and any non-git rule.

## Findings
- Partly quoted option words (`git clean -"f"`, `git reset --"hard"`, `git branch -"D" x`) still hide the option in every git rule; same risk class, left out by the user's answer 3; candidate for a new issue.
- The push force and push main/master rules look ahead to the end of the line, not to the end of push's own arguments, so `git push origin feature && rm -f x` and `git push origin feature && git checkout main` give false asks; same reach problem as clean's, outside this issue's scope.
- `git restore "--staged" a.js` asks today (the quoted word counts as a path) although it only unstages; it keeps asking under this plan because no ask may be lost outside the clean exception.

## Acceptance criteria
- **AC1** (regression) Given the Bash tool and, separately, the PowerShell tool, when the guard receives `git checkout main a.js 2>x -f`, `git checkout main 2>x a.js -f`, `git checkout main a.js 2>&1 -f`, `git checkout main a.js <x --force`, `git switch main 2>x --discard-changes`, `git switch main 2>x -f`, `git restore --staged a.js 2>x --worktree` or `git clean src 2>x -f`, then it asks, and the reason contains "local changes" for checkout, switch and restore and "untracked" for clean.
- **AC2** Given either tool, when the guard receives `git clean -n src` + newline + `tail -f log`, `git clean -n` + newline + `rm -f x`, `git clean -n src; tail -f log`, `git clean -n src && rm -f x`, `git clean -n src # -f` or `git clean -n src 2>&1 | grep -f pats`, then it gives no decision.
- **AC3** Given either tool, when the guard receives `git clean src -f`, `git clean -d src -f`, `git clean src --force`, `git clean -n src 2>x -fd` or `git -C x clean src -f`, or on the Bash tool `git clean src \` + newline + `-f`, or on the PowerShell tool `git clean src` + space + backtick + newline + `-f`, then it asks and the reason contains "untracked".
- **AC4** Given either tool, when the guard receives `git checkout main 2>&1`, `git checkout main a.js 2>&1 | grep -f pats`, `git checkout main a.js > log; rm -f x`, `git switch main >x`, `git switch main 2>x; rm -f x` or `git restore --staged a.js 2>&1 && echo --worktree`, then it gives no decision.
- **AC5** Given either tool, when the guard receives `git clean "-f"`, `git clean '-fd'`, `git clean "--force"`, `git clean src "-f"`, `git reset "--hard"`, `git reset '--hard' HEAD~1`, `git branch "-D" x`, `git branch '-D' x`, `git checkout "."` or `git checkout '.'`, then it asks, and the reason contains "untracked" for clean, "reset" for reset, "branch" for branch and "local changes" for checkout.
- **AC6** Given either tool, when the guard receives `git restore --staged "--worktree" a.js`, `git restore --staged '-W' a.js`, `git switch "--discard-changes" main`, `git switch main '--discard-changes'`, `git stash "drop"`, `git stash 'clear'`, `git push "--force" origin feature` or `git push origin feature '-f'`, then it asks, and the reason contains "local changes" for restore and switch, "stash" for stash and "Force push" for push.
- **AC7** Given either tool, when the guard receives `git reset -q --hard`, `git reset HEAD~1 --hard`, `git reset --merge`, `git reset --keep HEAD~1`, `git reset -q HEAD~1 --merge` or `git reset HEAD~1 "--keep"`, then it asks and the reason contains "reset".
- **AC8** Given either tool, when the guard receives any of `git reset --soft HEAD~1`, `git reset --mixed HEAD~1`, `git reset HEAD a.js`, `git reset -q`, `git reset "--soft" HEAD~1`, `git clean "-n" src`, `git branch "-d" x`, `git checkout "main"`, `git switch "main"`, `git stash "pop"`, `git stash 'list'`, `git push "--force-with-lease" origin feature` or `git push origin "feature"`, then it gives no decision; and the whole existing guard test suite passes with no existing row edited or removed.
- **AC9** Given either tool, when the guard receives a 500 KB input built from one repeated unit: `git checkout a b 2>x ` repeated then `-f` (ask, "local changes"), `git reset x ` repeated then `--hard` (ask, "reset"), `git clean -n x` + newline + `tail -f y` + newline repeated (no decision), `git stash "x" ` repeated (no decision), then each reaches the stated decision within 2 s; and the existing repeated `git clean x `, `git reset x ` and `git checkout a b ` rows keep their decisions within 2 s.
- **AC10** Given a BASE-vs-HEAD fuzz of at least 100,000 generated git commands per tool (BASE = the guard before this issue), mixing the subcommands above with plain, fully quoted and partly quoted option words, redirections, newlines, `;`, `&&`, `|`, `#` comments and line continuations, when every command is judged by both versions, then the number of commands that ask on BASE and get no decision on HEAD is 0, apart from `git clean` commands in which every clean force token lies after the end of clean's own arguments; the counts and the exception list are recorded in the review.

## Assumptions
- Shared argument end (for `checkout`, `clean`, `restore`, `switch`): an unquoted newline, `;`, `&`, `&&`, `|`, `||`, or a `#` comment after whitespace. A redirection (`>x`, `>>x`, `2>x`, `2> x`, `<x`, `2>&1`, `>&2`) does not end the arguments; the `&` inside `2>&1` / `>&2` is part of the redirection, not a separator. A Bash backslash-newline or PowerShell backtick-newline continuation does not end the arguments. An unterminated quote may hide later ends (fail closed).
- A redirection target (`x` in `2> x`) may be read as an argument word; asking because of that is allowed (fail closed), but no AC4 form may ask.
- Reset's own arguments end at the same shared end. A `--hard` / `--merge` / `--keep` after that end may ask (fail closed) but is not required to. Every reset form that asks today keeps asking (e.g. `git reset` + newline + `--hard`, `git reset --hard-x`).
- Reason for `--merge` / `--keep` only needs to contain "reset"; the existing `--hard` reason text is unchanged.
- "Fully quoted word": the entire word is one double- or single-quoted span, read as its content (so `"-fd"` is the group `-fd`). Partly quoted words, `$'...'` and backtick escapes may stay without a decision; asking on them is allowed.
- A quoted word may only add an ask, never remove one that BASE gives (e.g. `git restore "--staged" a.js` keeps asking).
- The `branch -D` rule stays case-sensitive for the quoted form too: `git branch "-d" x` gives no decision.
- `git push origin "main"` already asks (main/master rule); no change needed there.
- Needing more words than the word cap fails closed (ask), as long as the AC9 rows keep their decisions.
- New or changed reason texts only need the keywords named in the criteria.
- "No decision" is what the test suite writes as `allow`.

## Knowledge candidates
- Argument end: where a git subcommand's own arguments stop (newline, `;`, `&`, `|`, `#` comment); since #84 for checkout, here shared by checkout, clean, restore and switch, and no longer stopped by redirections (seen: issue #86, #84 review).
- Clean force token: a `--force` or a short group holding `f`/`F` after whitespace; the unit the clean reader looks for after a path (seen: the guard's clean reader).
- Fully quoted word: a whole word in one pair of double or single quotes, read as its content; partly quoted words are not read (seen: #84 Assumptions, user answer 3 on #86).
- BASE-vs-HEAD fuzz: random git commands judged by the guard before and after a change; any ask turned into no decision must be explained or is a defect (seen: reviews of #65, #76, #78, #84).

## Answers
- Q1 which ask→no-decision changes are allowed -> (a) only `git clean` calls whose every force token lies after the end of clean's own arguments; the fuzz shows 0 others.
- Q2 which rules get the redirection fix -> (c) checkout, clean, restore and switch, with one shared argument end.
- Q3 which quoted forms -> (a) fully quoted words only; partly quoted forms go under Findings for a new issue.
- Q4 extra quoted forms -> (a) add `git branch "-D" x` and `git checkout "."`.
- Extra scope (no new issue) -> the reset rule reads `--hard`, `--merge` and `--keep` anywhere in reset's own arguments, so `git reset -q --hard` and `git reset HEAD~1 --hard` ask; soft and mixed resets stay with no decision.
