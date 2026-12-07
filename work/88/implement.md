# Implement #88
## Summary
The git scan in hooks/guard.js now (1) extends the shared argument end (`buildArgIndex`) with a shell reading (escaped quotes and separators, PowerShell block comments), (2) reads push's own arguments only (up to that end) instead of to the line end, and (3) tests every git rule also on "read words" (quotes and escapes removed: `-"f"`, `$'-f'`, `-\f`, `re"set"`, PS backtick). The delete scan is untouched.

## Behaviors
- AC1 block comments / escaped quotes keep git's arguments open (checkout, clean, reset; `git <# n #> reset --hard`; `checkout main <# n #> a.js -f`) → `#88 ... ask` rows (red on BASE → green)
- AC5 escaped separators (`\;` `\|` `\&`, PS backtick `;` `|`) → `#88 ... ask` rows
- AC6 push reads to the shared argument end (no-decision forms, asks for `2>x -f`, `feature:main`, continuations) → `table allow` + `#88 ask` rows
- AC2/AC3/AC4 read words for reset, push, clean, checkout, switch, restore, branch, stash, `checkout .` and subcommand names → `#88 ... ask` rows
- AC7 safe quoted spellings stay quiet → `table('allow')` rows
- AC8 known limit rows (`-$f`, `$'\x2d-hard'`, `$'\055f'`) → `#88 known limit ...`
- AC9 500 KB rows (push, reset, stash, clean `\;`, clean `<# n #>`) → `timedRun 88 ...`
- AC10 differential fuzz → `work/88/fuzz.js` (see Verification)

## Verification
- `node --test hooks/` → 1797 tests, 1796 pass, 0 fail, 1 skipped (pre-existing skip)
- `node work/88/fuzz.js git:245a4eb hooks/guard.js 100000 <seed>` (reads 245a4eb guard.js through git, no copy; the push exception now counts only pushes with no opener after push on their line; fuzz SUBSTS gained the quoted, `${}`, `<( )`, PS `{}` and `@{}` forms), seeds 1-3: other losses 0 and deny changes 0 in Bash and PowerShell. Push exception: Bash 529/542/537, PowerShell 886/911/948.
- `node work/86/fuzz.js <BASE guard.js> hooks/guard.js 100000 1` (the SM's command) → Bash: loseOther 1363, PowerShell: loseOther 1428, deny changes 0 (round 1 figures). All of these are `git push` calls whose force/main token lies after push's own arguments (e.g. `git push >x |  grep -f pats`, `git push feature #  ls -F`): the exception the issue allows. work/86/fuzz.js only knows the clean exception, so it files them as "other"; work/88/fuzz.js (push exception, fixed continuation literal, new word forms) is the one that can verify AC10.
- BASE copy: `work/88/base-guard.js` was not committed; BASE = `git show 245a4eb:hooks/guard.js` (extracted to the scratchpad).
- 500 KB timing (`node work/88/timing.js`, 9 shapes of 450-510 KB: push with `$( ` runs, plain `; tail -f` runs, many pushes, `(` and `{` runs, PS `@{`, quoted substitutions, backtick pairs, 35000 lines): all 149-312 ms (< 2 s).

## Deviations
- The read pass takes word boundaries from a per-text word table (`buildReadWords`, linear, strict `gitWordEnd` mode) and looks a walk position up in it (`ctx.wordAt`) instead of calling `gitWordEnd` in `walk` before the rules. Reason: calling it at every `git` match is quadratic on `git $( git $( ...`. A word that is not a table word start (e.g. inside a quoted mention) gets only the raw rules (BASE behaviour).
- `gitWordEnd` got an optional `strict` parameter (used only by the word table): only the dialect's own escape escapes inside `"..."` and the "backslash before the closing quote" heuristic is off. Without it a PowerShell string like `"a`" ; "` was cut short and fuzz found 1 push loss per 100k.
- `readWord` stops at an unquoted separator (`; | & < > )`), so `git push $'-f';` reads `-f`.
- More than 16 unparseable words in one text: the rest is split at whitespace (keeps the pass linear); the raw rules are unaffected.
- Tests for tasks 1-4 were committed before the AC2-4 rows; one early commit contains rows that were still red (fixed in the next commit).
- Fuzz tag `pushTag` skips a spelling that belongs to the other dialect (backtick in Bash, `$'..'`/backslash in PowerShell): the generator only emits spellings in the tool's own dialect.

## Review round 2
- Critical (separator inside `$( )`, Bash backticks, PS `( )` ended push's arguments) → fixed: `shellHidden` hides the text of `$( )` (both dialects), Bash backtick pairs and PowerShell `( )` groups, nesting-aware, one pass. Six ask rows added, plus clean and checkout with a substitution (closes the former out-of-scope clean case; `git checkout $(a | b) -- a.js` still gives no decision, a gap in the checkout word walk, not the argument end). Fuzz gets substitution parts.
- Push force: now also `-uf`, `-fu` (any short-flag cluster with f) and `+refspec` (plain and quoted); ask rows added, plus allow rows for `-u` and `echo +x` after a separator.
- Minor: misplaced `cmtClose` comment moved; BASE note and PowerShell count fixed → fixed.

## Review round 3 (SM decision: fail closed instead of a context stack)
- Round 2 Critical (separator inside quoted substitutions, `${ }`, `<( )`, `>( )`, PS `{ }`, `@{ }`, case pattern `)`) → fixed by failing closed: `ctx.pushEnd` (hooks/guard.js). Push uses the shared argument end only when no opener (Bash backtick, `(`, `{`; these cover `$( $(( <( >( ${ @( @{`) follows push on the same line; otherwise it reads to the line end like BASE. A PowerShell backtick is the escape / continuation char, so it is not an opener there (fuzz showed continuation losses otherwise). Only plain false asks such as `git push origin x; tail -f log` stay gone.
- Round 2 shellHidden substitution hiding kept: it still widens the argument end of the other rules.
- Ask rows added for every Critical example, both dialects, force and main (guard.test.js, "Round 3"). Allow rows kept (`; tail -f log`, `| grep -f pats`), plus `#  ls -F`.
- Minor 1 (push -uf / +refspec scope not recorded in plan.md): not touched here, the SM owns plan.md.
- Minor 2 (git inside a substitution runs past its own separators) and the duplicated Verification text: Verification text fixed; Minor 2 is fail-closed, left.

## Knowledge candidates
- Plain reading / shell reading: the two readings of the git argument index; the argument end is the later of the two (seen: guard.js buildArgIndex).
- Read word: a word with quotes and escapes removed; since #88 a git rule fires on the raw or the read word (seen: guard.js readWord).
- Push exception: the only ask->no decision change allowed in the #88 fuzz: a push whose force / main token lies after push's own arguments and with no nesting opener after push on its line (seen: work/88/fuzz.js pushTag).
- Nesting opener: a Bash backtick, `(` or `{` after push on its line; makes the push rules read to the line end (seen: hooks/guard.js pushEnd).

## Out of scope
- guard.js (`start` regex): the `git` command word itself is not read with quotes removed (`"git" reset --hard`).
- `wordScan` (unparseable words in quoted mentions) keeps raw rules only.
- work/86/fuzz.js continuation literal bug stays in #86's script.
- Raw-mode `argWord` reads PS `<#` as a redirection plus a `#` word; only read mode steps over block comments.
