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
- `node --test hooks/` → 1846 tests, 1845 pass, 0 fail, 1 skipped (pre-existing skip)
- `node work/88/fuzz.js git:245a4eb hooks/guard.js 100000 <seed>`, seeds 1-3 → all exit 0. Bash push exception 239 / 238 / 228, PowerShell 271 / 289 / 278; other ask->no decision 0, deny changes 0 in every run. The generator now also emits odd spans (`>| out`, ` #y`, NBSP/VT/FF before `#`, PS backtick-space `#y`, `--%`, typographic quotes, lone CR); the exception tag uses a mirror of the guard whitelist (`plainSpan` in fuzz.js).
- `node work/86/fuzz.js <BASE guard.js> hooks/guard.js 100000 1` (the SM's command) → Bash: loseOther 1363, PowerShell: loseOther 1428, deny changes 0 (round 1 figures). All of these are `git push` calls whose force/main token lies after push's own arguments (e.g. `git push >x |  grep -f pats`, `git push feature #  ls -F`): the exception the issue allows. work/86/fuzz.js only knows the clean exception, so it files them as "other"; work/88/fuzz.js (push exception, fixed continuation literal, new word forms) is the one that can verify AC10.
- BASE copy: `work/88/base-guard.js` was not committed; BASE = `git show 245a4eb:hooks/guard.js` (extracted to the scratchpad).
- `node work/88/timing.js` → 9 shapes of 450-510 KB, 206-430 ms each (< 2 s).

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

## Review round 4 (SM decision: whitelist, fail closed by construction)
- Round 3 Critical (non-separator stops: `>|`, ` #y`, PS backtick-space, `--%`, typographic quotes, NBSP/VT/FF before `#`) → fixed by a whitelist. `ctx.argEnd` (hooks/guard.js, `plainTable`) uses the shared argument end only when every char from the `git` word to the line end is plain; otherwise it reads to the line end. Push, clean, checkout, restore, switch and reset all use it (`ctx.pushEnd` is now an alias). The round 3 opener check is gone: `(`, `{`, backtick, `$` are simply not plain.
- Plain: ASCII letters, digits, space, tab; `- _ . / : @ = , + ~ ^ * ? ! [ ]`; `'` `"`; `; | & < > #`. Not plain: `>|`, `--%`, a `#` that is not at the start or after space/tab/LF (PowerShell also allows `<#`), anything else (backslash, backtick, `$ ( ) { } %`, non-ASCII, VT, FF), a CR not before an LF.
- Line end = LF only (Bash minor fixed in the fuzz and the guard). An LF after an odd run of backslash/backtick is a continuation, and an LF inside a PowerShell `<# #>` is not a line end either; without that the fuzz found 4 ask->allow losses (continuations, block comments).
- Out-of-scope rows of round 3 (clean, checkout, reset with `>|`, ` #y`, `--%`, typographic quotes) now ask: ask rows added with every Critical example (force and main).
- Gains (no decision -> ask): everyday set of 48 command/dialect pairs (`git checkout main; tail -f log`, `git clean -n; ls -F`, `git push origin feature; tail -f log`, pushes with `$(..)`, `# note`, `2>&1 | tail -f`, `é`, `%` etc.) → 0 changed against HEAD before this round. Gains appear only when a non-plain char (such as `$x`, `(a)`) shares the line with a git clean/checkout/... call that is followed by a separator and a force-like flag, e.g. `git clean $x; ls -F`, `git clean -n $x; rm -f y`, `git checkout main $B; tail -f l` now ask (4 of 8 such probes). The fuzz counts 21-23 % gains per run, but its generator is mostly odd spans (backslashes, quotes, substitutions); not an everyday rate.
- Fuzz minor (Bash line end) → fixed: plainSpan mirror ends at LF only.
- PowerShell here-string: `git push origin @"
"@ --force` still asks, so it is not a limit; I could not build a no-decision here-string case. The Start-Process limit rows are in as known limits.

## Review round 5 (SM decision: apply the reviewer fixes as proposed)
- Critical 1 (odd quote on an earlier line shifts quote state) -> fixed: the shared early end is used only when the git word is outside every quote in both the plain and the shell reading; otherwise line-end fallback. Ask rows added for the comment and heredoc examples, force and main, both tools.
- Critical 2 (multi-line quote on a non-plain line) -> fixed: the fallback takes the later of the quote-aware end and the line end. Ask rows added for clean, checkout and reset, both tools.
- Minor (backslash and backtick run count in plainTable) -> not changed; no real loss found.
- Minor (wording "fails closed by construction") -> reworded in the guard.js comment: the end is the later of two ends.
- Fuzz: new parts for odd-quote comment or heredoc before the git line, and real quoted arguments (with separators or an LF) and non-plain words. On the old code the fuzz finds 9 other losses in 30000; on the fix seeds 1-3 give 0 other losses and 0 deny changes (Bash push exception 212/213/213, PowerShell 243/273/257).
- Verification: node --test hooks/ -> 1868 tests, 1867 pass, 0 fail, 1 skipped; node work/88/timing.js -> all shapes under 330 ms.

## Review round 6 (SM decision: stricter trust test)
- Round 5 Critical (readings trusted although a hidden quote char shifts both; git inside a quoted string run by a nested shell) -> fixed. The shared early end now also needs: every char from the text start to the git line's LF is plain (`plain.nextBad[0] >= plain.nextLf[gitFrom]`) and no `#`, `<<`, `@'` or `@"` before the git word. The first such position is computed once per text (`firstShifter`, linear). Otherwise the later fallback end, as before.
- Ask rows added for every round 5 example (comment, CRLF comment, `$(...)` quote, heredoc, here-string, typographic-quote `iex` with no prefix; force and main, both tools). Allow rows kept: `git commit -m "msg" && git push origin feature; tail -f log`, `git push origin feature; tail -f log`.
- Minor (`git push origin $x` + LF + `--force`): not changed. The token is a separate command, so it fits the push exception. Pinned with an allow row in both tools.
- Fuzz: new nested-shell part (`bash -c`, `sh -c`, `zsh -c`, `powershell -c`, `pwsh -Command`, `iex`, `Invoke-Expression`) after an odd-quote comment, heredoc, here-string, `$(..."'"...)` or a block comment, plus the typographic-quote `iex`. HEAD must ask wherever BASE asks. On the round 5 guard it finds 3343 losses in 8000; on this fix 0 (seeds 1-3, all exit 0).
- Verification: seeds 1-3 (100000) other losses 0, deny changes 0; Bash push exception 207/208/211, PowerShell 236/265/251; timing.js all shapes under 330 ms; node --test hooks/ -> 1894 tests, 1893 pass, 0 fail, 1 skipped.

## Knowledge candidates
- Plain reading / shell reading: the two readings of the git argument index; the argument end is the later of the two (seen: guard.js buildArgIndex).
- Read word: a word with quotes and escapes removed; since #88 a git rule fires on the raw or the read word (seen: guard.js readWord).
- Plain span (`plainTable`): whitelist for the shared argument end: only when every char from the git word to the line end is plain, otherwise git's arguments read to the line end (seen: hooks/guard.js).
- Push exception: the only ask->no decision change allowed in the #88 fuzz: a push whose force / main token lies after push's own arguments, on a line whose span is plain (seen: work/88/fuzz.js pushTag, plainSpan).

## Out of scope
- Nested-shell form with clean or reset after an odd-quote comment gave no decision on BASE too; the round 6 trust test closes it as a side effect.
- guard.js (`start` regex): the `git` command word itself is not read with quotes removed (`"git" reset --hard`).
- `wordScan` (unparseable words in quoted mentions) keeps raw rules only.
- work/86/fuzz.js continuation literal bug stays in #86's script.
- Raw-mode `argWord` reads PS `<#` as a redirection plus a `#` word; only read mode steps over block comments.

## Review round 7
- [Critical] argEnd trust test checked the git word's line, not push's argument position → fixed. The condition now uses `plain.nextBad[0] >= plain.nextLf[p]` and `firstShifter >= p`. The doc comment is updated to match (also fixes the Minor).
- Tests: guard.test.js "Round 7" rows ask for `-C` and `-c` with a quoted LF (LF and CRLF), force and main, both tools; Bash also with a double-quoted option value and with backticks.
- Fuzz part added to work/88/fuzz.js: a quoted LF in a git option value (`-C`, `-c`, `--git-dir=`) before push, with a non-plain char on the push line. 40000 cases per seed, 0 losses.
- Verification: `node --test hooks/` → 1914 tests, 1913 pass, 0 fail, 1 skipped. Fuzz seeds 1-3 → exit 0, push exception counts unchanged (Bash 207/208/211, PowerShell 236/265/251), 0 other losses, 0 nested-shell losses. timing.js → all shapes under 700 ms.
