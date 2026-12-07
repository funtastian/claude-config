# Review #88 (round 5)
VERDICT: changes-requested

## Checks
- `node --check hooks/guard.js` → ok. The project has no lint or build step.
- `node --test hooks/` → 1868 tests: 1867 pass, 0 fail, 1 skipped (the existing status-line skip).
- `node work/88/fuzz.js git:245a4eb hooks/guard.js 100000 <seed>` → exit 0 for all three seeds. Counts are push exception / other ask->no decision / deny changes / gains:
  - seed 1: Bash 212/0/0/21863, PowerShell 243/0/0/22530
  - seed 2: Bash 213/0/0/21804, PowerShell 273/0/0/22650
  - seed 3: Bash 213/0/0/21805, PowerShell 257/0/0/22522
  - These match implement.md. The generator only builds git lines where git really runs at the top level. It never puts git inside a quoted string that a nested shell runs, so it cannot produce the Critical below.
- `node work/88/timing.js` → 9 shapes of 450-510 KB, 184-318 ms each (all under 2 s). Exit 0.
- Probe harness (in-process, BASE 245a4eb vs HEAD, about 80 hand-made forms in both dialects) → results under Spec and Findings.
- Real-shell argv check: a stub stood in for git and printed the argv it received. It ran under Git Bash and Windows PowerShell 5.1 for the Critical examples.
- Scratch copy of guard.js with the proposed fix (worktree untouched) → every Critical example asks, and the everyday `git push origin feature; tail -f log` still gives no decision. Fuzz seed 1: Bash 207/0/0, PowerShell 236/0/0, exit 0.

## Spec
- Round 4 Critical 1 (odd quote on an earlier line) → fixed as proposed (hooks/guard.js:625: shared end only when `hiddenPlain[gitFrom]` and `hiddenShell[gitFrom]` are both 0). All five round 4 examples ask on HEAD in their dialects, force and main. Rows are in guard.test.js "Round 5".
- Round 4 Critical 2 (multi-line quote on a non-plain line) → fixed as proposed (hooks/guard.js:626: `Math.max(idx.nextTerm[p], plain.nextLf[p])`). `git clean $x "a`+LF+`b" -f`, the `é` and `%` forms, checkout and reset all ask in both tools. Rows added.
- Round 4 Minor (wording "fails closed by construction") → reworded in the guard.js comment.
- AC1-AC9 → met, as in round 4. The suite is green, and the test diff only adds rows: 0 removed lines against BASE.
- SM focus list. None of these loses an ask outside the exception:
  - CRLF: `'a`+CRLF+`;b' --force`, `"a`+CRLF+`b" -f`. Both are gains.
  - `&&`, `||`: the losses only drop tokens that come after the real separator.
  - `2>&1`, `>&2`, `<&0`, `&>>`, `2>>&1`, `>>&`, `3>&1`, `*>&1`: all still ask.
  - `<<<'a;b'`, `<<'E;F'`, `>>log`, `<in`: all still ask.
  - `#` after whitespace inside the span: `'x #y' --force` asks. ` #y --force` is a real comment.
  - PS block comments holding `'`, `"`, `;` or an LF: all ask.
  - PowerShell `&` call operator lines: `& git push origin 'a;b' --force`, `&git push ...`, `& git push origin 'a''b;' --force` all ask.
- AC10 / Scope: "No ask turns into no decision, except `git push` calls whose every force token and every main/master token lies after the end of push's own arguments" → **wrong**. See the Finding.
- Everyday commands → met. `git push origin feature; tail -f log` and `git commit -m "msg" && git push origin feature; tail -f log` give no decision.
- Nothing unrequested was added.

## Findings
- [Critical] hooks/guard.js:625 (`argEnd`). The check trusts the two readings whenever both say the git word is outside a quote, but both readings can be wrong in the same direction. A quote char that neither reading sees as text makes both readings think the real opening quote before `git` closes something. Such chars sit in a comment, a heredoc or here-string body, or a `"$(... "'" ...)"` substitution. PowerShell typographic quotes are a second way in: neither reading sees them as quotes at all. Either way git really sits inside a quoted string, and a nested shell runs that string (`bash -c`, `sh -c`, `powershell -c`, `pwsh -Command`, `iex`). Each case below is a plain git line, both readings put git outside quotes, and the force or main token is inside push's own arguments in the shell that runs it. Each asks on BASE and gives no decision on HEAD:
  - Bash: `# it's` + LF + `bash -c 'git push origin "'"a;b"'" --force x'`. Real argv: `<push><origin><a;b><--force><x>`.
  - Bash: the same with `sh -c` and `main`. Real argv: `<push><origin><a;b><main><x>`.
  - Bash: `x="$(echo "'")"; bash -c 'git push origin "'"a;b"'" --force x'`. No comment is needed, and the same works with `cd y; git ...` inside the string.
  - Bash: `cat <<EOF` + LF + `it's` + LF + `EOF` + LF + `bash -c '...'` (same tail).
  - PS: `# it's` + LF + `powershell -c 'git push origin ''a;b'' --force x'`, and the same with `Invoke-Expression`, `iex` (also `main`) and `pwsh -Command`. Real argv (powershell -c and Invoke-Expression): `<push><origin><a;b><--force><x>`.
  - PS: `$x = @'` + LF + `it's` + LF + `'@` + LF + `iex '...'`, and `$x = "$(echo "'")"; iex '...'`.
  - PS, no prefix at all: `iex ‘git push origin ''a;b'' --force x` + LF + `’`. The typographic quote is a real quote in PowerShell, but neither reading treats it as one. Real argv: `<push><origin><a;b><--force><x>`.
  - CRLF variants of the comment examples behave the same way.
  - The token lies inside push's own arguments, so this is not the allowed exception. Round 4's argument ("if git really sits inside a quote, it is only a mention") does not hold once a nested shell runs the string.
  - Fix: trust the readings only when nothing before the git word can shift their quote state. Add two conditions to the shared-end test:
    - Every char from the start of the text to the git line's LF is plain: `plain.nextBad[0] >= plain.nextLf[gitFrom]`, not `nextBad[gitFrom]`. This excludes `$( )`, escapes and typographic quotes.
    - The text before the git word has no `#`, no `<<` and no `@'` or `@"`. This excludes comments, heredocs and here-strings.
    - Everything else falls back to the later end, as now. I checked this in a scratch copy: every example above asks, the everyday `git commit -m "msg" && git push origin feature; tail -f log` still gives no decision, and fuzz seed 1 exits 0. The `/#|<<|@['"]/` prefix test I used is quadratic over many git words, so precompute the first such position once per text.
  - Tests: add ask rows for the examples above, force and main, both tools where they apply. Include the typographic-quote `iex` row with no prefix.
  - (confidence 90)

## Minor
- hooks/guard.js:626 (fallback) vs BASE's FORCE_TOKEN: on a non-plain line, `git push origin $x` + LF + `--force` asked on BASE only because `\s` matched the LF itself. It gives no decision on HEAD, in both tools. The token is a separate command in the real shell, so this fits the issue's push exception. It does not fit the fuzz's narrower tag (plain span only), and the fuzz never puts a token right after an LF. Record it as part of the exception, or add an allow row so the behaviour is pinned.

## Knowledge candidates
- Reading phase: both argument-index readings count every quote char from the text start. A quote in a comment, a heredoc or here-string body, or a nested `"$(...)"` shifts both readings in the same way, so they can agree with each other and still disagree with the shell (seen: this review, Finding).
- Nested-shell string: git inside a quoted string passed to `bash -c`, `sh -c`, `powershell -c`, `pwsh -Command` or `iex` really runs, so a quoted git is not always only a mention (seen: this review, Finding).
- PowerShell typographic quotes (‘ ’ “ ” „): real quote chars to PowerShell, invisible to both readings (seen: this review; round 3 ODDS in work/88/fuzz.js).

## Out of scope
- The same nested-shell form with clean or reset (`# it's` + LF + `bash -c 'git clean x "'"a;b"'" -f'`, PS `powershell -c 'git reset ''a;b'' --hard x'`) gives no decision on BASE and on HEAD. It is pre-existing, because BASE used the same plain `termTable` end there. The proposed fix would close it as well.
- PowerShell here-strings on the git line itself (`git push origin @'` + LF + `it's;` + LF + `'@ --force`) give no decision on BASE and on HEAD. This is pre-existing and already recorded as a known limit.
