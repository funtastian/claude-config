# Design #19

## Constraints
- All git ask rules live in the `ask` table at hooks/guard.js:22-30 as `[regex, reason]` pairs. Every one starts with the literal `\bgit\s+<subcommand>`, and that is the whole bug. `decide` (hooks/guard.js:39-43) and `respond` (:32-36) stay as they are. The fix is the regexes only.
- Reason texts must not change (plan: Out of scope). The exact force-push reason is pinned by hooks/guard.test.js:91-96.
- `branch -D` stays case-sensitive (hooks/guard.js:27-28, plain `RegExp`, not `R`). The other git rules stay case-insensitive through `R()` (hooks/guard.js:11).
- `--force-with-lease` stays unprompted. Today the `(\s|$)` after `--force|-f` excludes it (hooks/guard.js:23). That tail is kept unchanged.
- The file stays one self-contained CommonJS script with no `require` (work/18/design.md:6; cloud/setup.sh fetches only this file).
- Masking from #18 is already in this worktree. `isTextCommand` treats a git segment as text only when word 2 is `commit` (hooks/guard.js:67), so any `git <global-option> ...` segment makes the masker bail and the original text is judged (hooks/guard.js:382-383). Quotes in option values therefore reach the regexes intact, but the regexes must also tolerate masked `""`/`''`.
- The rules run on whole call texts of up to 500 KB within 2 s (hooks/guard.test.js:213-224). Any new regex fragment must have one parse per token, with no nested ambiguous quantifiers (see Task 1).
- Risk stance (plan, Answers): an unneeded prompt is acceptable, a missed dangerous command is not. If the words in front of a subcommand can be read in more than one way, a rule must fire if any of those readings puts the dangerous subcommand there.
- Tests: `node:test` + `node:assert` in hooks/guard.test.js, spawn-based helpers `run`, `decisionOf`, `table` (hooks/guard.test.js:6-15). Run with `node --test hooks/`. All existing tests must stay green.

## Assumptions
- One shared regex fragment, the **git prefix**, replaces `\bgit\s+` in all six git rules. It means: `\bgit`, then zero or more global-option groups, each preceded by whitespace, then whitespace. A global-option group is an option word plus an optional value word. Recognizing any option-shaped word, not just the five named in the plan, covers the plan's assumption that other global options (`-p`, `-P`, `--bare`, `--namespace=`, `--exec-path=` ...) get the same treatment, with no list to maintain.
- Treating "option followed by an optional value" as a regex choice gives the plan's "when unsure, ask" behavior for free. `git -C status reset --hard` matches because `status` can be read as the value of `-C`.
- The criteria name Bash commands only. The same `ask` table serves the PowerShell dialect, so PowerShell gets the fix too. It gets no test of its own, because no criterion asks for one.

## Tasks
1. Add the regression test for AC1, then make the force-push rule see through `-C <dir>`. In hooks/guard.test.js, add a helper `sameAsk(withOptions, without)`. It registers one test that runs both commands and asserts that both decisions are `ask` and both `permissionDecisionReason` strings are identical. Use it for `git -C ../repo push --force origin feature` vs `git push --force origin feature`, and for `git -C ../repo push -f origin feature` vs `git push -f origin feature`. Confirm red. In hooks/guard.js, next to `dangerTarget` (:10), add a string constant `gitPrefix` (a `String.raw` fragment) built from these pieces:
   - **word**: one or more of these pieces, and no two piece types may start with the same character:
     - a double-quoted run, where backslash or backtick escapes the next character
     - a single-quoted run
     - a backslash or backtick followed by any one character
     - one character that is not whitespace, a quote, a backslash or a backtick
   - **option word**: `-` followed by an optional word, so `-C`, `--no-pager`, `--git-dir=../x` and `--git-dir="../my repo"` all qualify.
   - **value word**: a word that does not start with `-`.
   - **global-option group**: an option word, then optionally whitespace and a value word.
   - **gitPrefix**: `\bgit`, then zero or more groups of (whitespace, global-option group), then whitespace.

   Because value words cannot start with `-`, every token is either an option or a value, so the fragment parses in linear time. Add a two-line comment that says it matches git global options and that any reading of them that reveals a risky subcommand counts (fail closed). Replace the leading `\bgit\s+` of the force-push rule (:23) with `gitPrefix`. Keep `push\b.*\s(--force|-f)(\s|$)` unchanged. | files: hooks/guard.js, hooks/guard.test.js | covers: AC1
2. Make `reset --hard` see through global options. Add `sameAsk` tests comparing `git -C ../repo reset --hard` and `git -C ../repo reset --hard HEAD~1` with `git reset --hard` (AC2). Add `table('ask', ...)` cases for `git -C status reset --hard` and `git status && git -C ../repo reset --hard` (AC7, bullets 2 and 3). Confirm red, then replace `\bgit\s+` in the reset rule (:25) with `gitPrefix`. | files: hooks/guard.js, hooks/guard.test.js | covers: AC2, AC7
3. Test every option kind named in the plan, singly, in both `=` and space forms. Add `sameAsk` tests for AC3 (`git -c core.editor=vim push --force origin feature` vs `git push --force origin feature`; `git -c user.name=x reset --hard` vs `git reset --hard`). Add `table('ask', ...)` cases for AC4 (`--git-dir=` and `--git-dir <path>` with push -f, `--git-dir=` with reset --hard), AC5 (`--work-tree=` and `--work-tree <path>` with reset --hard, `--work-tree=` with push --force) and AC6 (`--no-pager` with push --force and with reset --hard). These should already pass with the Task 1 fragment. If any is red, fix `gitPrefix`, not the test. | files: hooks/guard.test.js (hooks/guard.js only if red) | covers: AC3, AC4, AC5, AC6
4. Handle several options and quoted values together. Add `table('ask', ...)` for `git --no-pager -C "../my repo" -c core.pager=less --git-dir=.git --work-tree=. push -f origin feature` (AC7, bullet 1). If it is red, fix the double-quoted piece of the **word** pattern in `gitPrefix`. | files: hooks/guard.test.js (hooks/guard.js only if red) | covers: AC7
5. Make the remaining git ask rules see through global options. Add `sameAsk` tests comparing `git -C ../repo push origin main` with `git push origin main`, `git -C ../repo clean -fd` with `git clean -fd`, `git -C ../repo branch -D old` with `git branch -D old`, and `git -C ../repo checkout .` with `git checkout .`. Confirm red, then replace `\bgit\s+` with `gitPrefix` in the push-main rule (:24), the clean rule (:26), the branch -D rule (:28) and the checkout/restore rule (:29). The branch -D rule stays a plain case-sensitive `new RegExp(...)`. `gitPrefix` contains no letters whose case matters except `git`, which is lowercase today too. | files: hooks/guard.js, hooks/guard.test.js | covers: AC9
6. Pin the no-prompt cases. Add a test asserting that `git push --force-with-lease origin feature` and `git -C ../repo -c core.pager=less push --force-with-lease origin feature` both return `allow`, the same decision (AC8). Add `table('allow', ...)` for `git -C ../repo status`, `git -c core.pager=less log`, `git --no-pager -C ../repo reset --soft HEAD~1` and `git --git-dir=.git push origin feature` (AC10). These should be green on first run. If any is red, `gitPrefix` is too loose, so narrow it without breaking Tasks 1 to 5. Then run the full `node --test hooks/`, including the #18 timing tests at hooks/guard.test.js:213-224. | files: hooks/guard.test.js (hooks/guard.js only if red) | covers: AC8, AC10

## Coverage
Coverage: 10/10; unserved tasks: none

## Out of scope
- hooks/guard.js:67 `isTextCommand` only treats `git commit` as a text command when `commit` is word 2. So `git -C x commit -m "..."` is never masked, and its message is judged as command text (fail closed, pinned by hooks/guard.test.js:122). Teaching the masker about global options is a separate item.
- hooks/guard.js:24 push-to-main rule: `\b(main|master)\b` also matches inside names like `feature-main` (from explore.md, not run).
- hooks/guard.js:4 header comment lists only some of the ask rules. It is not updated here.
- No timing test feeds a long run of git global options (for example `git ` followed by `-a ` many thousand times). The fragment is designed to parse in linear time, but no criterion asks for such a test. It is a candidate follow-up.
- `git` reached through other wrappers with options of their own (for example `git` aliases, or `hub`) is not covered by the ask rules today and stays that way.
