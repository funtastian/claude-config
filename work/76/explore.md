# Explore #76
## Entry points
- decide(text, ps) (hooks/guard.js:470): deny list, then deleteDeny, then gitAsk; returns ['ask', 'Guard hook: <why>.'] or null
- gitAsk(text, ps) (hooks/guard.js:124): gitScan on original text, then on joinContinuations view if that gave no reason
- gitScan(text, ps) (hooks/guard.js:145): finds `git(.exe)? ` mentions, walks options, tests rules at each word
- Hook stdin/stdout wrapper: respond(decision, reason) (hooks/guard.js:463); ps flag selects PowerShell vs Bash dialect

## Touched code
- hooks/guard.js:22-30 `gitRules` (sticky regex + reason): reset --hard (L25), clean\s+-[a-zA-Z]*f (L26, only first option, short group), branch -D (L28, lowerOnly), (checkout|restore)\s+(--\s+)?\.(\s|$) (L29, reason "Discarding all local changes")
- hooks/guard.js:132 FORCE_TOKEN = /\s(--force|-f)(\s|$)/iy: push force lookahead needs whitespace or end after flag; `)` and `"` do not match (relevant to S2)
- hooks/guard.js:133 MAIN_TOKEN: push to main/master lookahead
- hooks/guard.js:135-143 aheadTable: right-to-left token table, used by push rules at L152-153
- hooks/guard.js:151-155 rules array: two push rules with ahead tables, then gitRules mapped with ahead=null
- hooks/guard.js:179-205 walk(m, from, limit): tests rules at each word, skips options (dash words), returns 'sub' at first non-option word, else 'limit'/'bad'/reason; MAX_GIT_OPTIONS=12 (L21)
- hooks/guard.js:35-98 gitWordEnd: word end for bash/PowerShell quoting; quote idiom `'"'"'` is handled by the quote branches at L63-66 and L40-53
- hooks/guard.js:156-177 mentionLimit: quoted git mention in clean text read only to its closing quote (`span.ok` requires separators around quote)
- hooks/guard.js:209-227 wordScan: fallback when a word is unparseable; tests rules at each whitespace-separated word
- hooks/guard.js:228-237 scan loop: on 'limit' with a mention limit, re-walks to n; 'bad' goes to wordScan
- hooks/guard.js:20 GIT_TOO_COMPLEX text; gitRules reason strings are used verbatim in ask reason

## Patterns and conventions
- Rule table of [sticky RegExp, reason, lowerOnly?, ahead?]: gitRules L24-30, rules L151-155
- Reason text shared with plain form: "Shared reasons with the plain form are unchanged" (guard.js:22)
- Case handling: `i` flag everywhere except branch -D (case-sensitive, L27)
- Fail-closed comments: guard.js:4, 356-357, 473
- Timing budget: `budget = 4*n + 100000` (L148), charged in walk and wordScan
- Test helpers: `table(expected, commands, tool)` (guard.test.js:13), `decisionOf` (:9), `reasonOf` (:228), `sameAsk` (:229), `timedRun` (:286), `scanTimed` (:377)
- Duplicated helpers in #65 block: `sameAskT` (guard.test.js:528), `timedT` (guard.test.js:535), inside block opened at guard.test.js:524; `rep` at :527, `FORCE`/`MAIN` constants at :543+

## Tests
- Runner and command: node:test (`require('node:test')`, guard.test.js:1). No package.json or npm script found in this worktree; the command is not defined here (unknown).
- Layout: hooks/guard.test.js spawns hooks/guard.js via spawnSync (guard.test.js:6-8); the GUARD_SCRIPT env var overrides the script path
- Closest example: table('ask', ...) at guard.test.js:336 and sameAsk('git -C ../repo clean -fd', 'git clean -fd') at guard.test.js:250
- Existing rows touching the plan: allow 'git checkout main' (guard.test.js:78); ask 'git checkout .', 'git restore .', 'git checkout -- .' (guard.test.js:71); timing row `for (const unit of [... 'git restore x ' ...]) timedT(..., 'allow', tool)` at guard.test.js:614 (S6 rewrite target)

## Essential files
- hooks/guard.js (lines 20-30, 124-239, 470-478 are the git path)
- hooks/guard.test.js (lines 1-15, 71-78, 228-254, 284-292, 336, 524-614)
- work/76/plan.md (scope, AC1-AC10)
- work/65/explore.md and work/65/test.md (origin of the #65 timing and sameAskT/timedT helpers; not read in depth)
- README.md (guard description; grep hit only, not read)

## Out of scope
- guard.js:26 comment-free rule `clean\s+-[a-zA-Z]*f` reads only the first option after clean; the plan's Findings say -f/-fd/-fdx already ask. Consistent with plan, no bug.
- guard.test.js:71 and :78 contain the `git checkout .` ask and `git checkout main` allow rows; no issue found.
- No package.json in worktree (unknown how the suite is run), noted in Tests.
- CONTEXT.md does not exist at the worktree root (checked).
