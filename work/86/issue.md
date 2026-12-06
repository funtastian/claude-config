# #86 Guard: git options after redirections, git clean argument reach, quoted options in other git rules

Found while working on #84 (review round 2). These git-rule gaps were already there before #84. All of them are rare forms.

- **Options after a redirection are not read:**
  - `git checkout main a.js 2>x -f` and `git checkout main 2>x a.js -f` get no decision.
- **`git clean` reads too far:** `cleanForces` has the reach problem that #84 fixed for checkout. `nextWord` crosses newlines, and `ctx.lastCleanForce()` searches the whole text. This causes false asks, e.g. `git clean -n src` followed by a newline and `tail -f log`.
- **Quoted option words** in the other git rules are not read:
  - `git clean "-f"`, `git reset "--hard"`;
  - restore, stash, push, and `switch --discard-changes`.

Done when:
- the quoted forms and the redirection forms ask;
- `git clean`'s arguments end where #84's checkout arguments do;
- a BASE-vs-HEAD fuzz shows no ask turned into an allow.

