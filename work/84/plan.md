# Plan #84: Guard: last git gaps (checkout paths then -f, pathspec-from-file, switch -C / checkout -B, quoted options)

## Reproduction
1. Send the guard a Bash or PowerShell tool call with `git checkout main a.js -f` or `git checkout main a.js b.js --force`.
2. Send `git checkout --pathspec-from-file=list.txt` or `git checkout HEAD --pathspec-from-file=list.txt`.
3. Send `git checkout "-f" main`, `git checkout '-f' main` or `git switch "-f" main`.
4. Send `git switch -C feature` or `git checkout -B feature`.

## Expected
Steps 1 to 3: the guard asks before the command runs, on both tools, with a reason that names local changes. Step 4: no decision (decided here, see Assumptions). `git checkout <branch>` and `git switch <branch>` keep getting no decision.

## Actual
Steps 1 to 4: no decision. Steps 1 to 3 run without a prompt and can overwrite uncommitted changes to files.

## Scope
- `git checkout` asks when `-f` / `--force` follows one or more path words (git reads options after paths).
- `git checkout --pathspec-from-file` (with `=value` or a separate value, with or without a commit before it) counts as naming paths, so it asks.
- `git checkout` treats a whole-word quoted `-f` / `--force` (double or single quotes) as the force flag.
- `git switch` treats a whole-word quoted `-f` / `--force` (double or single quotes) as the force flag.
- `git switch -C` / `git checkout -B`: no rule is added; the decision and its reason are recorded.
- Everyday `git checkout <branch>` and `git switch <branch>` stay without a decision, and no existing test row changes its decision.

## Out of scope
- The recursive delete scan (#75 changes it in parallel); this issue changes only the git rules.
- A general quote reader for option words: quoted options in other git rules (`clean`, `reset`, `restore`, `stash`, `push`, switch `--discard-changes`) are not covered (see Findings).
- `git checkout <commit> <path>` without `--` and without a force flag (see Findings).
- Changing the wording of any existing reason text.

## Findings
- `git checkout main a.js` / `git checkout HEAD a.js` (two non-option words, no `--`, no `-b`/`-B`/`--orphan`) overwrite a.js from the commit and throw away its local changes, but get no decision; the second word can only be a path, so this looks like a real gap that #76 and #78 left open.
- Quoted option words still hide the risk in the other git rules, e.g. `git clean "-f"` and `git reset "--hard"` get no decision today; same class of gap as this issue, outside the checkout/switch narrowing.

## Acceptance criteria
- **AC1** (regression) Given the Bash tool and, separately, the PowerShell tool, when the guard receives `git checkout main a.js -f`, `git checkout main a.js b.js -f`, `git checkout HEAD a.js --force` or `git -C x checkout main a.js -f`, then it asks and the reason contains "local changes".
- **AC2** Given either tool, when the guard receives `git checkout --pathspec-from-file=list.txt`, `git checkout HEAD --pathspec-from-file=list.txt` or `git checkout --pathspec-from-file list.txt`, then it asks and the reason contains "local changes".
- **AC3** Given either tool, when the guard receives `git checkout "-f" main`, `git checkout '-f' main`, `git checkout "--force" main` or `git checkout main a.js "-f"`, then it asks and the reason contains "local changes".
- **AC4** Given either tool, when the guard receives `git switch "-f" main`, `git switch '-f' main` or `git switch "--force" main`, then it asks and the reason contains "local changes".
- **AC5** Given either tool, when the guard receives `git switch -C feature`, `git switch -C feature origin/main`, `git checkout -B feature` or `git checkout -B feature HEAD~1`, then it gives no decision; and the no-rule decision with its reason is written under Assumptions in this plan and on issue #84.
- **AC6** Given either tool, when the guard receives any of `git checkout main`, `git checkout -b fix-login`, `git checkout -q main`, `git checkout "main"`, `git switch main`, `git switch -c feature` or `git switch "main"`, then it gives no decision; and the whole existing guard test suite passes with no existing row edited or removed.
- **AC7** Given either tool, when the guard receives `git checkout a b ` repeated to 500 KB followed by `-f`, then it asks with a reason containing "local changes" within 2 s; and the existing `git checkout -q x ` and `git switch x ` repeated rows still give no decision within 2 s.

## Assumptions
- SM defaults taken (no user round): no rule for `git switch -C` / `git checkout -B`; only quoted `-f` / `--force` for checkout and switch, no general quote reader; `git checkout <branch>` and `git switch <branch>` stay without a decision. No current ask may turn into no decision.
- Decision for `-C` / `-B` (to be posted on issue #84 by the SM): no rule, because the reflog keeps the old branch tip (the commits can be recovered) and nothing in the working tree is lost. Combined with a force flag (`git checkout -fB x`) the existing force ask still applies.
- "Whole-word quoted" means the entire word is `"-f"`, `'-f'`, `"--force"` or `'--force'`. Partly quoted forms (`-"f"`, `"-"f`), Bash `$'-f'` and PowerShell backtick escapes may stay without a decision; asking on them is allowed but not required.
- A quoted `--discard-changes` on `git switch` is not required to ask (SM narrowing); asking on it is allowed.
- A short flag group holding `f` after paths (`git checkout main a.js -qf`) and unambiguous abbreviations (`--forc`, `--pathspec-f`) may ask; not required.
- After `git checkout <path>`, a `-f` on a later line, in a later command or in a comment may ask (fail closed); keeping it quiet is allowed but not required.
- A `git checkout` with more path words than the guard's word cap may ask (fail closed), as long as the existing repeated rows in AC7 keep their decisions.
- New or changed reason texts only need the keywords named in the criteria.

## Knowledge candidates
- Guard decisions (deny / ask / no decision): the guard hook denies catastrophic commands, asks first on risky ones, and otherwise stays silent ("no decision", pass-through) (seen: hooks/guard.js header, guard.test.js `table` rows).
- Fail closed: anything the guard cannot parse or model gives an ask (or a whole-text scan), never a pass-through (seen: hooks/guard.js comments, SM note for #84).
- Both tools: every guard rule is tested on the Bash tool and the PowerShell tool (seen: guard.test.js loops over `['Bash', PS]`).
- Word cap (MAX_GIT_OPTIONS = 12): the git argument readers read at most 12 words after the subcommand; needing more fails closed and the rule fires (seen: hooks/guard.js git rules comment).
- Repeated-unit timing rows (`timedRun`): a 500 KB input built from one repeated unit must reach its expected decision within 2 s (seen: guard.test.js `timedRun`, `rep78`).
