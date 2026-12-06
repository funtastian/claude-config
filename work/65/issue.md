# #65 Guard: quadratic push rules and remaining git parse gaps

Found while working on #19 (Dev and Reviewer, rounds 3–4).

Pre-existing gaps and costs in `hooks/guard.js`, none of them changed by #19:

1. **Quadratic push rules.** `push\b.*\s(--force|-f)(\s|$)` and `push\b.*\b(main|master)\b` run `.*` to the end of the line at every `push` word. 200 KB of `git push x ` repeated takes about 7–9 s; the hook timeout is 15 s. Fix idea: a failed tail match at position p also fails at every later p on the same line, so test once per line.
2. **Line continuation** hides the subcommand: `git \<newline> push --force` is allowed.
3. **`git.exe`** is not matched by `\bgit\s+`.
4. **Quoted option words** are read as the subcommand: `git "-C" ../repo reset --hard` and `git '--no-pager' reset --hard` are allowed. Bash ANSI-C quoting (`$'a\''`) can shift quote parity.
5. **False positives** after #19: an unparseable word after a `git -<x>` mention in unmasked text asks "too complex", e.g. `git log --grep "git -C it's"`. `isTextCommand` only masks `git commit` when `commit` is word 2.
6. **Reason order:** with several risky git commands in one call, the reason now comes from the first one in the text, not the old rule order. Decision unchanged.
7. Header comment (guard.js:4) doesn't list all ask rules.

Done when: each case has a test row with the intended decision, and the push rules answer in under 2 s for 500 KB inputs.

