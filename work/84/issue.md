# #84 Guard: last git gaps (checkout paths then -f, pathspec-from-file, switch -C / checkout -B, quoted options)

Found while working on #78 (review round 2). The guard's git rules (`hooks/guard.js`) give no decision on these. All of them were already missed before #78.

- `git checkout <a> <b> -f`: the force flag comes after the paths.
- `git checkout --pathspec-from-file=…`
- `git switch -C <branch>` and `git checkout -B <branch>`. These reset an existing branch to another commit. Commits that only that branch held become unreachable, though the reflog still has them.
- Option words in quotes, e.g. `git checkout "-f" main`.

Done when:
- the first two and the quoted `-f` have ask test rows;
- for `-C`/`-B`, a rule is added or the decision not to add one is written in the issue;
- everyday `git checkout <branch>` and `git switch <branch>` stay allowed.

