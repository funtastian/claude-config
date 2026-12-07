# Review #88 (round 4)
VERDICT: changes-requested

## Checks
- `node --check hooks/guard.js` → ok. The project has no lint or build step.
- `node --test hooks/` → 1846 tests: 1845 pass, 0 fail, 1 skipped (the existing status-line skip).
- `node work/88/fuzz.js git:245a4eb hooks/guard.js 100000 <seed>` → exit 0 for all three seeds. Counts are push exception / other ask->no decision / deny changes / gains:
  - seed 1: Bash 239/0/0/21665, PowerShell 271/0/0/22870
  - seed 2: Bash 238/0/0/21697, PowerShell 289/0/0/22673
  - seed 3: Bash 228/0/0/21656, PowerShell 278/0/0/22709
  - These match implement.md. The generator builds one command line at a time. It never puts an odd quote on an earlier line, and never builds a multi-line quote on a non-plain line, so it cannot produce either Critical below.
- `node work/88/timing.js` → 9 shapes of 450-510 KB, 164-314 ms each (all under 2 s). Exit 0.
- Probe harness (in-process, BASE 245a4eb vs HEAD, about 130 hand-made forms in both dialects) → results under Spec and Findings.
- Real-shell argv check: a stub stood in for git and printed the argv it received. It ran under Git Bash and Windows PowerShell 5.1 for every loss listed under Findings, and for the doubtful PowerShell forms (`x' '; '`, `[a;b]`, `a,;`, a backtick-LF attached to a word).

## Spec
- AC1-AC5, AC7, AC8 → met. The suite is green, and the test diff only adds rows; no existing row was removed or edited.
- AC6 → met for the listed rows.
- AC9 → met (suite rows plus timing.js).
- AC10 → met as the fuzz script measures it. The script cannot generate the Critical forms below.
- Round 3 Critical forms → all ask on HEAD in their dialect, force and main:
  - Bash `>|`, `\ #y`, escaped tab, VT and FF before `#`, NBSP before `#`
  - PowerShell backtick-space `#y`, `--%`, typographic quotes
- Whitelist edge probes with no loss on a single plain line:
  - `#`: after `;`, after `"`, `<#` in PS and in Bash, a block comment holding `;`, `'` or an LF
  - `&`: `&>`, `&>>`, `2>&1`, `>&2`, `<&0`
  - `<` and `>`: `<<EOF`, `<<<`, `<>`, `>>`, `*>`
  - quotes holding separators, PS `''` and `""` doubling
  - CRLF, lone CR, U+2028, tabs
- Losses that fall under the allowed exception (the token follows a real separator):
  - `x #y; --force`, `x<TAB>#y --force`, `x & --force`, `x |& --force`
  - `'a"b' ; "c' --force`
  - `git push origin feature` + LF + `--force`. BASE asked here only because FORCE_TOKEN's `\s` matched the LF itself.
  - Bash `x \\` + LF + `--force`: an even backslash run, so the LF ends the line.
  - PS `C:\x\` + backtick + LF + `--hard`: real PS gives git the single argument `C:\x\<LF>--hard`, so this is not a real `--hard`.
  - PS `x' '; ' --force`, `[a;b] --force`, `a,; --force`: real PS gives a parse error or a real separator.
- Scope: "No ask turns into no decision, except `git push` calls whose every force token and every main/master token lies after the end of push's own arguments" → **wrong**. See both Findings.
- Everyday commands → met. These about 45 commands, in both dialects, give no decision on HEAD:
  - status, diff, log, add, commit -m with `;` in the message
  - `push -u`, `push; tail -f log`, `--force-with-lease`, pull, fetch
  - `checkout -b`, `switch -c`, `restore --staged`, stash, stash pop
  - `clean -n`, `reset --soft`, `branch -d`
  - `$(...)` arguments, a commit heredoc followed by push
  - `2>&1 | tail`, `--grep="--force"`
- Nothing unrequested was added.

## Findings
- [Critical] hooks/guard.js:622 (`argEnd`, plain case) with hooks/guard.js:123 (`buildArgIndex`): the whitelist checks only the chars from the `git` word to the line end. But the quote state of both readings at the `git` word comes from all the text before it. An odd quote on an earlier line opens a "quote" in both readings, which neither reading knows is not a quote. Examples are an apostrophe or `"` in a `#` comment, or in a Bash heredoc body. That fake quote closes inside push's arguments, so a separator inside a real quote becomes the argument end. Each of these is a plain git line, asks on BASE, gives no decision on HEAD, and was checked in the real shell:
  - Bash and PS: `# say "hi` + LF + `git push origin "a;b" --force`. Real argv: `<push><origin><a;b><--force>` in both shells.
  - Bash and PS: `# say "hi` + LF + `git push origin feature -o "ci.skip; x" --force`
  - Bash and PS: `# it's` + LF + `git push origin 'a;b' main`
  - Bash and PS: `echo a #'` + LF + `git push origin x '; ' --force`. Real argv: `<x><; ><--force>`.
  - Bash: `git commit -F- <<EOF` + LF + `Don't` + LF + `EOF` + LF + `git push origin x '| ' -f`
  - Here the force/main token is inside push's own arguments, so this is not the allowed exception.
  - Fix: use the shared end only when the `git` word is outside every quote in both readings (`hidden[gitFrom] === 0` in the plain and the shell reading). Otherwise fall back to the line end. Once both readings start outside a quote at `git`, a span of plain chars is read the same way as the shell reads it. If `git` really sits inside a quote, it is only a mention.
  - Tests: add ask rows for the examples above, force and main, both tools.
  - (confidence 92)
- [Critical] hooks/guard.js:622 (`argEnd`, non-plain case): the fallback `Math.max(p, plain.nextLf[p])` stops at the first LF and ignores quotes. BASE used the quote-aware `nextTerm` for clean, checkout, reset, restore and switch, and that end runs past an LF inside a quote. So on any line that holds one non-plain char (`$`, `%`, `é`, a backslash, ...), a multi-line quoted argument now cuts the arguments short. Each of these asks on BASE and gives no decision on HEAD, in both tools:
  - `git clean $x "a` + LF + `b" -f`. Real argv: `<clean><1><a⏎b><-f>` in Bash and PS.
  - `git clean é "a` + LF + `b" -f`
  - `git clean src % 'a` + LF + `b' -f`
  - `git checkout main $x "a` + LF + `b" -f`
  - `git reset HEAD~1 $x "a` + LF + `b" --hard`
  - None of these is a push, so the exception does not apply.
  - Fix: let the fallback take the later of the two ends: `Math.max((argIdx ??= buildArgIndex(text, ps)).nextTerm[p], plain.nextLf[p])`. For push this only widens the end past BASE's line end, which is fail closed.
  - Tests: add ask rows for the examples above.
  - (confidence 95)

## Minor
- hooks/guard.js:568-600 (`plainTable` `cont`): the continuation run counts backslashes and backticks together in both dialects. So PS `` C:\x\` `` + LF is read as an even run (a line end), while `termTable` reads the same LF as a continuation. Today the joined view, or the fact that PS keeps an LF escaped by a word-attached backtick inside the word, hides any effect, and I found no real loss. Counting only the dialect's own escape char would match `termTable`.
- work/88/implement.md "Review round 4": "Fails closed by construction" (also in the `argEnd` comment) does not hold while the two Findings stand. Reword the claim once they are fixed.

## Knowledge candidates
- Plain span (`plainTable`): the whitelist for the shared argument end. Only when every char from the `git` word to the LF is plain do git's arguments end at the shared end; otherwise they read to the line end (seen: hooks/guard.js:567-622).
- Prefix quote state: the argument index reads quotes from the start of the text, so an odd quote in an earlier comment or heredoc body shifts the quote state of later git lines (seen: this review, Finding 1).
- Real-shell argv check: run the command with a stub that prints its argv in place of git, under Git Bash and Windows PowerShell, to show which words git really receives (seen: review rounds 2-4).

## Out of scope
- Finding 1's prefix quote state also hits clean, checkout and reset, but BASE has the same gap there (same `termTable`). For example `echo a #'` + LF + `git clean x '; ' -f` gives no decision on BASE and on HEAD, so it is pre-existing. The Finding 1 fix would close it as well.
- PowerShell here-strings (`@"` ... `"@ --force`) and `Start-Process git -ArgumentList '...'` give no decision on BASE and on HEAD. They are pre-existing and already recorded as known limits.
- PowerShell splatting `@x` with `$x = '--force'` set on an earlier line is a variable form. It gives no decision on BASE and HEAD; this is the AC8 class.
