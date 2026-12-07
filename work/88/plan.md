# Plan #88: Guard: git obfuscation forms (block comments, partly quoted options) and push argument reach

## Reproduction
1. On the PowerShell tool, send the guard `git checkout main a.js <# n #> -f` or `git clean src <# n #> -f`.
2. On the Bash tool, send `git clean src \"x" ; " -f`.
3. On either tool, send `git clean -"f"`, `git reset --"hard"`, `git branch -"D" x` or `git push --"force" origin feature`; on the Bash tool also `git clean $'-f'` or `git reset --ha\rd`.
4. On either tool, send `git push origin x; tail -f log` or `git push origin feature && git checkout main`.

## Expected
Steps 1 to 3: the guard asks before the command runs, with the reason of the matching git rule, because git receives the hidden option (`-f`, `--hard`, `-D`, `--force`). Step 4: no decision, because the `-f` belongs to `tail` and the `main` to `git checkout`, not to `git push`.

## Actual
Steps 1 to 3: no decision, so the command runs without a prompt and can discard local changes, delete untracked files, reset, force-delete a branch or force-push. Step 4: the guard asks (a false ask), because the push rules look ahead to the end of the line instead of the end of push's own arguments.

## Scope
- A PowerShell block comment (`<# ... #>`, on one line or spanning lines) among git's words does not end a git subcommand's arguments and does not hide the words after it, also when it sits between `git` and the subcommand.
- An escaped quote (Bash `\"` and `\'`, outside quotes or `\"` inside double quotes; PowerShell backtick-quote) does not open or close a quote when the guard looks for the end of a git subcommand's arguments.
- Every git word is read with its quotes and escapes removed: partly quoted option words (`-"f"`, `--"hard"`, `-'D'`), Bash `$'...'` words, Bash backslashes inside option words and PowerShell backtick escapes are read as the option they spell, in every git rule.
- The same reading applies to the subcommand name (`re"set"`, `p"ush"`), to `stash drop` / `stash clear` and to `checkout .`.
- Escaped separators (Bash `\;`, `\|`, `\&`; PowerShell backtick-`;` and backtick-`|`) do not end a git subcommand's arguments.
- The push force rule and the push main/master rule read only push's own arguments, up to the shared argument end; forms inside push's arguments keep asking.
- Everyday git commands and quoted or escaped spellings of safe options stay without a decision; no existing test row changes.
- Forms that need a full shell parser (an option or subcommand built from a variable or a command's output) are recorded as test rows labelled "known limit".
- Long inputs (500 KB) still reach their decision within the existing time limit.
- No ask turns into no decision, except `git push` calls whose every force token and every main/master token lies after the end of push's own arguments.

## Out of scope
- Options or subcommands built at run time from variables or command output (`-$f`, `$(echo -f)`): known-limit rows only.
- Unambiguous abbreviations of long options (`--har`, `--merg`).
- New push forms that are not obfuscation: short option groups holding `f` and `+` refspecs (see Findings).
- Changing the wording of any existing reason text.
- How the Bash tool reads `<#` (block comments are a PowerShell form).
- The recursive delete scan and any non-git rule.

## Findings
- The push force rule misses `git push -uf origin x` (a short group holding `f`) and `git push origin +feature` (a `+` refspec forces that branch); both force-push without a prompt and are everyday spellings, not obfuscation. The user asked for no new issues from this round, so the SM decides whether to file it.
- The #86 fuzz script has a broken Bash continuation literal (#86 review, Minor 1): every Bash backslash-newline counts as a separator. It must be fixed before the script is reused for AC10, or real losses after a continuation are misfiled as exceptions.

## Acceptance criteria
- **AC1** (regression) Given the PowerShell tool, when the guard receives `git checkout main a.js <# n #> -f`, `git clean src <# n #> -f`, `git reset HEAD~1 <# n #> --hard`, `git clean src <# n` + newline + `#> -f` or `git <# n #> reset --hard`, then it asks, and the reason contains "local changes" for checkout, "untracked" for clean and "reset" for reset; and given the Bash tool, when it receives `git clean src \"x" ; " -f`, `git clean src "a\" ; " -f` or `git checkout main a.js \'x' ; ' -f`, and given the PowerShell tool, when it receives `` git clean src `"x" ; " -f `` or `` git clean src "a`" ; " -f ``, then it asks with "untracked" for clean and "local changes" for checkout.
- **AC2** Given the Bash tool and, separately, the PowerShell tool, when the guard receives `git clean -"f"`, `git clean src -'fd'`, `git reset --"hard"`, `git reset HEAD~1 --'merge'`, `git branch -"D" x`, `git checkout main a.js -"f"`, `git switch --"discard-changes" main`, `git restore --staged --"worktree" a.js`, `git push --"force" origin feature` or `git push origin feature -'f'`, then it asks, and the reason contains "untracked" for clean, "reset" for reset, "branch" for branch, "local changes" for checkout, switch and restore, and "Force push" for push; and on the Bash tool `git clean "-"f` and `git reset "--"hard` ask with the same reasons.
- **AC3** Given the Bash tool, when the guard receives `git clean $'-f'`, `git reset $'--hard'`, `git clean -\f`, `git reset --ha\rd`, `git branch -\D x` or `git push origin feature \-\-force`, and given the PowerShell tool, when it receives `` git reset --`hard ``, `` git switch --`discard-changes main `` or `` git push origin feature --for`ce ``, then it asks with "untracked" for clean, "reset" for reset, "branch" for branch, "local changes" for switch and "Force push" for push.
- **AC4** Given either tool, when the guard receives `git re"set" --hard`, `git p"ush" origin feature --force`, `git "push" origin main`, `git stash dr"op"`, `git st'ash' clear` or `git "checkout" .`, and on the Bash tool `git "re"set --hard`, `git re\set --hard`, `git stash $'drop'`, `git checkout \.` or `git checkout .''`, and on the PowerShell tool `` git re`set --hard `` or `` git checkout `. ``, then it asks, and the reason contains "reset" for reset, "Force push" for the force push, "main" for the push to main, "stash" for stash and "local changes" for checkout.
- **AC5** Given the Bash tool, when the guard receives `git clean src \; -f`, `git clean src \| -f`, `git clean src \& -f`, `git checkout main a.js \; -f` or `git push origin feature \; --force`, and given the PowerShell tool, when it receives `` git clean src `; -f ``, `` git clean src `| -f `` or `` git push origin feature `; --force ``, then it asks with "untracked" for clean, "local changes" for checkout and "Force push" for push.
- **AC6** Given either tool, when the guard receives `git push origin x; tail -f log`, `git push origin feature && rm -f x`, `git push origin feature && echo --force`, `git push origin feature && git checkout main`, `git push origin feature | grep -f pats`, `git push origin feature # main` or `git push origin feature` + newline + `git log main`, then it gives no decision; and when it receives `git push origin feature --force`, `git push origin feature 2>x -f`, `git push origin main 2>&1 | tail -3`, `git push origin feature:main` or `git push origin m"ain"`, or on the Bash tool `git push origin \` + newline + `--force`, or on the PowerShell tool `git push origin` + space + backtick + newline + `--force`, then it asks with "Force push" for the force forms and "main" for the main forms.
- **AC7** Given either tool, when the guard receives `git push --"force-with-lease" origin feature`, `git push origin fe"ature"`, `git clean -"n" src`, `git reset --"soft" HEAD~1`, `git branch -"d" x`, `git stash p"op"`, `git checkout m"ain"` or `git switch m'ain'`, or on the Bash tool `git clean -\n src` or `git reset $'--soft' HEAD~1`, then it gives no decision; and the whole existing guard test suite passes with no existing row edited or removed.
- **AC8** Given the Bash tool, when the guard receives `f=f; git clean -$f`, and given the PowerShell tool, when it receives `$f='f'; git clean -$f`, then it gives no decision, and each test row is labelled "known limit"; every other form found during the work that needs a full shell parser also gets a row labelled "known limit" that asserts its decision at the end of this issue.
- **AC9** Given either tool, when the guard receives a 500 KB input built from one repeated unit: `git push x; ` repeated then `tail -f y` (no decision), `git reset -"q" ` repeated then `--"hard"` (ask, "reset"), `git stash p"op" ` repeated (no decision), on the Bash tool `git clean x \; ` repeated then `-f` (ask, "untracked"), and on the PowerShell tool `git clean x <# n #> ` repeated then `-f` (ask, "untracked"), then each reaches the stated decision within 2 s; and the existing 500 KB rows keep their decisions within 2 s.
- **AC10** Given a BASE-vs-HEAD fuzz of at least 100,000 generated git commands per tool (BASE = the guard before this issue), mixing the git subcommands with plain, fully quoted, partly quoted and escaped option and subcommand words, Bash `$'...'` words, escaped quotes, escaped separators, PowerShell block comments, redirections, newlines, `;`, `&&`, `|`, `#` comments and line continuations, when every command is judged by both versions, then the number of commands that ask on BASE and get no decision on HEAD is 0, apart from `git push` commands in which every force token and every main/master token lies after the end of push's own arguments, and no deny decision changes; the counts and the exception list are recorded in the review.

## Assumptions
- BASE is the guard as merged after #86.
- Push's own arguments end at the same shared argument end as checkout, clean, restore, switch and reset (unquoted non-continuation line end, `;`, `&`, `|`, `#` after whitespace; redirections do not end them). A force or main/master token after that end may ask (fail closed) but is not required to, except in the AC6 no-decision forms.
- The main/master rule keeps matching `main` / `master` as a whole word inside a push argument (`feature:main`, `HEAD:master`, `origin/main` still ask).
- "Quotes and escapes removed" follows each shell: Bash double quotes, single quotes, `$'...'` (with `\'` and `\\` read as `'` and `\`), and a backslash outside quotes that stands for the next character; PowerShell double quotes, single quotes (`''` inside is one `'`), and a backtick that stands for the next character.
- PowerShell splits a word that starts with a quoted part and goes on (`"-"f` is the two arguments `-` and `f`). For such words the guard may ask on the PowerShell tool (fail closed) but is not required to; the criteria test them on Bash only.
- PowerShell backtick escapes that make a special character (`` `0 `a `b `e `f `n `r `t `u `v ``) are not the letter, so `` -`f `` is not `-f`; asking on them is allowed, not required.
- Numeric escapes inside Bash `$'...'` (`\x2d`, `\055`) may stay without a decision; if they do, they get a row labelled "known limit" (AC8).
- An escaped `#` (Bash `\#`, PowerShell backtick-`#`) and a PowerShell backtick-`&` may be read as not ending the arguments (fail closed); not required.
- An unterminated PowerShell block comment (`<#` without `#>`) may hide the rest of the text (fail closed).
- A word read with quotes and escapes removed may only add an ask, never remove one that BASE gives (e.g. `git restore --"staged" a.js` keeps asking).
- Where the escape-aware reading ends the arguments earlier than BASE did (e.g. Bash `git clean src \" ; rm -f x`), the guard may keep BASE's reach so that no ask is lost (AC10).
- Known-limit rows carry the label "known limit" and no issue number (user: no new issues).
- New or changed reason texts only need the keywords named in the criteria; existing reason texts are unchanged.
- Needing more words than the word cap fails closed (ask), as long as the AC9 rows keep their decisions.
- "No decision" is what the test suite writes as `allow`.

## Knowledge candidates
- Push exception: the only ask-to-no-decision change the #88 fuzz may show, a `git push` whose every force and main/master token lies after the end of push's own arguments (seen: user answer 2 on #88).
- Partly quoted word: a word that mixes quoted and unquoted parts (`-"f"`, `re"set"`); read with quotes removed since #88, while #86 read only fully quoted words (seen: issue #88, #86 Findings).
- PowerShell block comment: `<# ... #>`, which may sit inside a command line and span lines without ending the command (seen: issue #88, #86 review Minor).
- Known-limit row: a test row that asserts today's unwanted decision and is labelled "known limit"; for #88 without an issue number (seen: user answer on #88, #73, #75).

## Answers
- Q1 how far quote and escape removal reaches -> (a) every git word is read with quotes and escapes removed, including the subcommand name, stash drop/clear and `checkout .`.
- Q2 main/master push rule -> yes, it also uses the shared argument end; only those false asks may go away.
- Q3 escaped separators -> yes, Bash `\;` `\|` `\&` and PowerShell backtick-`;` and backtick-`|` do not end the arguments.
- Q4 Bash backslashes inside option words -> yes, read as the option.
- Defaults -> keep the earlier defaults; no new issues: anything that needs a full parser becomes a labelled known-limit row.

## Revisions
- 2026-12-07 (SM, review round 2): push force also asks on short-flag clusters containing f (`-uf`, `-fu`) and on `+refspec`. Push uses the shared argument end only when no nesting opener (Bash backtick, `(`, `{`) follows push on its line; otherwise it reads to the line end as before (fail closed).
