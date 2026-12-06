# #78 Guard: git rules miss Unicode spaces and checkout -f / switch --discard-changes / stash drop

Found while working on #76 (review round 1). The guard's git rules (`hooks/guard.js`) still miss these. Both gaps were already there before #76.

- **Unicode spaces.** The git walk (`gitWordEnd`, `walk`) splits words only on ASCII whitespace. So `git -C x<U+00A0>reset --hard` and `git --no-pager<U+00A0>reset --hard` get no decision. PowerShell's tokenizer treats NBSP, em space and similar characters as separators.
- **Other commands that throw away work** get no decision:
  - `git checkout -f` / `--force`;
  - `git switch --discard-changes` / `-f`;
  - `git stash drop` / `git stash clear`.

Done when: each form has an ask test row on both tools, everyday git commands stay allowed, and no existing allow row changes.


## Comments
Seen again while working on #76 (review rounds 2–3). More git gaps for this issue:
- `git clean src -f` and `git clean -d src -f` get no decision. A force flag after a path is missed, because git permutes options and `cleanForces` stops at the first path.
- Abbreviated `--worktree` is missed: `git restore --work --staged a.js` and `--worktr -S a.js` discard working-tree changes but get no decision. Treat any long option of at least 3 characters that `--worktree` starts with as worktree.
- `git restore --pathspec-from-file=…` gets no decision.
- stdin reader (guard.js, `raw += d`): each chunk is decoded on its own, so a multi-byte character split across a chunk boundary becomes U+FFFD. A spawned `git clean <NBSP x 100000>-f` gets no decision. Fix: `process.stdin.setEncoding('utf8')`.
- Fail-closed false ask, low priority: `git restore \` + newline + `--staged a.js` asks on Bash.
