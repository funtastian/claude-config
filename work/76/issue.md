# #76 Guard: remaining git gaps (quote idiom, --force) / --force", git clean)

Found while working on #65 (review round 1). The guard's git rules (`hooks/guard.js`) still miss these. All of them were already missed before #65.

- The `'"'"'` quoting idiom inside `bash -c` gets no decision: `bash -c 'git -C "it'"'"'s dir" reset --hard'`.
- A force flag directly followed by `)` or `"` is not caught: `git push origin x --force)`, `git push origin x --force"`.
- `git clean --force` (and `-f`/`-fd`/`-fdx`) is not caught. It deletes untracked files for good.
- Optional rule choice, not a bug: `git reset HEAD~1` and `git checkout -- <file>` get no decision.

Done when: the first three have an ask test row. For the fourth, a rule is added or the decision not to is written in the issue. No existing allow row changes.


## Comments
Seen again while working on #65: fold the test helpers `sameAskT`/`timedT` (the #65 block in hooks/guard.test.js) into the existing `sameAsk`/`timedRun`, now that #72 is merged.
Seen again while working on #65 (review round 2): `git checkout ."` and `git restore -- ."` (a `.` directly followed by `"`, e.g. inside `cmd /c "..."`) miss the checkout/restore rule (guard.js:29), like `--force"`. Add ask rows for them too.
