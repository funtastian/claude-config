# #19 Guard misses git force-push and hard reset when global options come first

`hooks/guard.js` asks before `git push --force` and `git reset --hard`, but only when the subcommand comes right after `git`. With a global option in between, such as `git -C <dir> push --force` or `git -C <dir> reset --hard`, there is no prompt. This is the case before and after the #18 fix.

Expected: global git options (`-C <dir>`, `-c key=val`, `--git-dir=...`) between `git` and the subcommand don't change the decision.

Found while working on #18.

