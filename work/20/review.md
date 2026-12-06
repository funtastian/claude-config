# Review #20
VERDICT: changes-requested
## Checks
- `node --test hooks/` (HEAD) → 403 tests, 402 pass, 0 fail, 1 skipped (pre-existing skip)
- `GUARD_SCRIPT=<BASE guard.js> node --test hooks/guard.test.js` → 59 fail: every new AC1–AC6 deny row, the task 6 fail-closed rows and 5 deny timing rows are red on BASE, so the regression rows really exercise the fix. The AC7/AC8/AC9 pin rows and the allow timing rows pass on BASE, as they should.
- No lint or build config in the repo (no package.json). n/a
- Ad hoc probe (scratchpad probe.js + cases1.js, 79 commands, both dialects) → all expected denies hold except the `>|` rows below. Fake misses: `"rm" -rf x\r/` denies (a false positive, so it fails closed). The `Remove-Item ... ; Get-ChildItem C:\` false positives are identical on BASE (old deny[1]). `cmd /c rd /q /s x ^& C:\` under PowerShell is allowed, but the PowerShell 5.1 parser rejects it (AmpersandNotAllowed), so it can't run.
- Timing (cases3.js, 22 inputs of about 500 KB, HEAD vs BASE) → every input that reaches only the new scan finishes in 79–167 ms on HEAD vs 69–135 ms on BASE. The one slow input (13.6 s on HEAD, 14.6 s on BASE, repeated `"Remove-Item" ... -Recurse -Force`) is the unchanged deny[1] lookahead regex, which design.md already lists as out of scope. The scan is linear.
## Spec
- AC1 regression forms deny → met (guard.js:228-244 deleteDeny, decide at 255-257; test rows guard.test.js:322-328 and task 4 loop under both tools; red on BASE)
- AC2 subshell/substitution → met (whole-text mode for `(`/`$(`/backtick; rows in the task 1 table and the task 5 PowerShell table)
- AC3 long/mixed rm options → met (markWord rm `--` prefix rule; task 3 table)
- AC4 quoted command word → met (quote chars are word breaks; deleteKind basename; rows in tasks 1 and 3)
- AC5 cmd rd/rmdir → met (rd kind, `/`-component `s`, no `;` close; 8 rows × 2 tools)
- AC6 prefixes → met (run opens on the delete word wherever it sits; task 1 rows)
- AC7 deny kept → met (deny array untouched; task 2 deny tables)
- AC8 ask kept → met (task 2 ask table)
- AC9 allow kept → met (task 2 allow tables)
- AC10 one test per AC1–AC6 command, suite green → met (`table()` makes one `test()` per command; suite 0 fail)
- Design task 6 "anything not modelled widens the run (fails closed)" → wrong for the Bash `>|` redirect, see Findings
- Design task 7 timing rows → met (9 `scanTimed` rows, all under 2 s)
## Findings
- [Important] hooks/guard.js:241-243 The clean-text separator rule treats the `|` in the Bash noclobber redirect `>|` as a pipe, so the run closes before the target. These real root deletes are allowed (verified: decision `allow` on HEAD; `bash -c 'set -o noclobber; echo hi >|f'` confirms `>|` is a redirect, so the following word is still an rm argument): `"rm" -rf >|log ~`, `rm -r --force >|log ~`, `rm -r --force >| log /`, `"rm" -rf >|/dev/null /`. These are AC4 and AC3 forms plus a redirect, and the old regex does not catch them either. The design's guarantee was that anything unmodelled widens the run; here the model is wrong instead, so the scan fails open. → In the `sep` test, treat `|` directly after `>` as part of the redirect, the same way `&` next to `<`/`>` is already handled (e.g. `(c === '|' && text[i - 1] !== '>')`). Add Bash deny rows `"rm" -rf >|log ~` and `rm -r --force >| log /` to the task 6 table. (confidence 85)
## Minor
- hooks/guard.js:233-243 Bash's deprecated arithmetic `$[ ... ]` hides separators from the shell (`echo $[1|1] after` prints `1 after`), but clean text treats its `;`/`|` as separators. As a result, `"rm" -rf $[1|1] ~` is allowed. This is obscure syntax, close to deliberate obfuscation. A cheap fix is to treat `$[` as unclean in isCleanText.
- hooks/guard.js:1-8 The file header comment still describes only the deny/ask regex lists and masking. One line about the new recursive delete scan and its fail-closed whole-text mode would keep the header accurate.
- hooks/guard.js:171-193 markWord branches on `kind` with an `if` chain, and deleteDeny repeats the kind list `['rm','rd','ri']`. A per-kind table of classifiers would keep the kind set in one place. This is optional.
## Out of scope
- `Remove-Item -Recurse -Force x; Get-ChildItem C:\` and `Remove-Item -Recurse -Force .\dist; Get-ChildItem .` are denied, because the old deny[1] `.*` crosses separators. The decision is identical on BASE (guard.js:125).
- The old deny[1] regex takes about 14 s on 480 KB of repeated `Remove-Item ... -Recurse -Force` (same on BASE, guard.js:125). This is already listed in design.md Out of scope but has no issue filed: it needs a follow-up, because a 15 s hook timeout means no decision.
- In PowerShell, `rd` and `rmdir` are aliases of Remove-Item, so `rd -Recurse -Force C:\` is not caught by either rule (pre-existing; similar to the alias gap listed in design.md).
