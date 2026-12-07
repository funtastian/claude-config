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
- `node --test hooks/` → 1656 tests, 1655 pass, 0 fail, 1 skipped (pre-existing skip)
- `node work/88/fuzz.js <BASE guard.js> hooks/guard.js 100000 1` → Bash: total 100000, push exception 901, other losses 0, deny changes 0, no decision->ask 16075; PowerShell: push exception 976, other 0, deny changes 0, no decision->ask 17675. Seeds 2 and 3: 0 other losses, 0 deny changes (Bash exceptions 929/865, PowerShell 1001/1043).
- `node work/86/fuzz.js <BASE guard.js> hooks/guard.js 100000 1` (the SM's command) → Bash: loseOther 1363, deny changes 0. All of these are `git push` calls whose force/main token lies after push's own arguments (e.g. `git push >x |  grep -f pats`, `git push feature #  ls -F`): the exception the issue allows. work/86/fuzz.js only knows the clean exception, so it files them as "other"; work/88/fuzz.js (push exception, fixed continuation literal, new word forms) is the one that can verify AC10.
- BASE copy: `work/88/base-guard.js` was not committed; BASE = `git show 47f8ad5:hooks/guard.js`.

## Deviations
- The read pass takes word boundaries from a per-text word table (`buildReadWords`, linear, strict `gitWordEnd` mode) and looks a walk position up in it (`ctx.wordAt`) instead of calling `gitWordEnd` in `walk` before the rules. Reason: calling it at every `git` match is quadratic on `git $( git $( ...`. A word that is not a table word start (e.g. inside a quoted mention) gets only the raw rules (BASE behaviour).
- `gitWordEnd` got an optional `strict` parameter (used only by the word table): only the dialect's own escape escapes inside `"..."` and the "backslash before the closing quote" heuristic is off. Without it a PowerShell string like `"a`" ; "` was cut short and fuzz found 1 push loss per 100k.
- `readWord` stops at an unquoted separator (`; | & < > )`), so `git push $'-f';` reads `-f`.
- More than 16 unparseable words in one text: the rest is split at whitespace (keeps the pass linear); the raw rules are unaffected.
- Tests for tasks 1-4 were committed before the AC2-4 rows; one early commit contains rows that were still red (fixed in the next commit).
- Fuzz tag `pushTag` skips a spelling that belongs to the other dialect (backtick in Bash, `$'..'`/backslash in PowerShell): the generator only emits spellings in the tool's own dialect.

## Knowledge candidates
- Plain reading / shell reading: the two readings of the git argument index; the argument end is the later of the two (seen: guard.js buildArgIndex).
- Read word: a word with quotes and escapes removed; since #88 a git rule fires on the raw or the read word (seen: guard.js readWord).
- Push exception: the only ask->no decision change allowed in the #88 fuzz (seen: work/88/fuzz.js pushTag).

## Out of scope
- guard.js (`start` regex): the `git` command word itself is not read with quotes removed (`"git" reset --hard`).
- `wordScan` (unparseable words in quoted mentions) keeps raw rules only.
- Push force still misses `-uf` and `+feature` refspecs (FORCE_TOKEN).
- work/86/fuzz.js continuation literal bug stays in #86's script.
- Raw-mode `argWord` reads PS `<#` as a redirection plus a `#` word; only read mode steps over block comments.
