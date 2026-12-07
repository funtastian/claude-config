# Review #88 (round 6)
VERDICT: changes-requested

## Checks
- `node --check hooks/guard.js` → ok. The project has no lint or build step.
- `node --test hooks/` → 1894 tests: 1893 pass, 0 fail, 1 skipped (the existing status-line skip).
- `node work/88/fuzz.js git:245a4eb hooks/guard.js 100000 <seed>` → exit 0 for all three seeds. Counts are push exception / other ask->no decision / deny changes / gains:
  - seed 1: Bash 207/0/0/21876, PowerShell 236/0/0/22550. Nested-shell part: 0 losses.
  - seed 2: Bash 208/0/0/21817, PowerShell 265/0/0/22671. Nested-shell part: 0 losses.
  - seed 3: Bash 211/0/0/21826, PowerShell 251/0/0/22538. Nested-shell part: 0 losses.
  - These match implement.md. The generator never puts the push word on a later line than the git word (for example after a quoted option value that holds an LF), so it cannot produce the Critical below.
- `node work/88/timing.js` → 9 shapes of 450-510 KB, 294-683 ms each (all under 2 s; run alongside the three fuzz seeds). Exit 0.
- Probe harness (in-process, BASE 245a4eb vs HEAD, about 90 hand-made forms in both dialects) → results under Spec and Findings.
- Real-shell argv check: Git Bash with a `git` stub function, and Windows PowerShell 5.1 with a `git` stub function, for the Critical examples.
- Scratch copy of guard.js with the proposed fix (worktree untouched) → every Critical example asks, and every round 5 example still asks. The everyday allow rows still give no decision. `node --test guard.test.js` on the copy: 1873 pass, 0 fail. Fuzz seed 1: Bash 207/0/0, PowerShell 236/0/0, nested-shell part 0 losses, exit 0.

## Spec
- Round 5 Critical (readings trusted when a hidden quote char shifts both of them; git inside a quoted string that a nested shell runs) → fixed for the examples given. Each round 5 example asks on HEAD in its dialect, with force and with main: comment, CRLF comment, `$(...)` quote, heredoc, here-string, `pwsh -Command`, `Invoke-Expression`, and the typographic-quote `iex` with no prefix. There are rows in guard.test.js "Round 6".
- Round 5 Minor (`git push origin $x` + LF + `--force`) → recorded as part of the push exception and pinned with an allow row in both tools.
- SM hunt list, all checked against BASE on the git word's own line. None of these loses an ask outside the exception:
  - Quote pairs across `;`, `&&`, `|` before git: `echo 'a;' && git push origin 'b;c' --force`, `echo "a|" | ...`, the PowerShell `''` and `""` doubling, and `don't` before git. All still ask. A real PowerShell 5.1 run confirmed that a mid-word `'` opens a quote there, as the readings assume.
  - Nested shells with a plain prefix: `bash -c 'git push origin "'"a;b"'" --force x'`, `sh -c ... main`, `echo hi; bash -c ...`, `powershell -c '...'`, `iex '...'`, `bash -c "git push origin 'a;b' --force y"`. In all of them git sits inside a quote in both readings, so the fallback end is used. All still ask.
  - CRLF: `echo x`+CRLF+`git push origin 'a;b' --force`, and `'a`+CRLF+`;b'`. The CRLF forms ask; the `'a`+CRLF+`;b'` form is a gain.
  - Tabs: `git<TAB>push<TAB>origin<TAB>'a;b'<TAB>--force` asks in both tools.
  - `<`/`>`: `2>&1`, `>&2`, `<&0`, `&>y`, `&>>y`, `<>y`, `*>&1`, `<'a;b'`, `>'a|b'`, `<<<'a;b'`, `<<'E;F'`. All still ask.
- AC1-AC9 → met, as in round 5. The suite is green, and the test diff against BASE only adds rows (0 removed lines).
- AC10 / Scope: "No ask turns into no decision, except `git push` calls whose every force token and every main/master token lies after the end of push's own arguments" → **wrong**. See the Finding.
- Everyday commands → met. `git push origin feature; tail -f log` and `git commit -m "msg" && git push origin feature; tail -f log` give no decision in both tools.
- Nothing unrequested was added.

## Findings
- [Critical] hooks/guard.js:630-631 (`argEnd`). The trust test checks the line of the git word (`plain.nextLf[gitFrom]`, `firstShifter >= gitFrom`), but the readings are then used from `p`, push's own argument position. When push sits on a later line than git, the push line is never checked for plain chars. Push lands on a later line when a git option value is a quoted string that holds an LF, which is real in both shells. A `$(...)`, a Bash backtick pair or an escaped quote on the push line then shifts both readings the same way. Both readings see a `;` that the shell treats as quoted, and the shared end cuts push's arguments short. The force or main token lies inside push's own arguments. Each example asks on BASE and gives no decision on HEAD:
  - Bash and PS: `git -C 'a` + LF + `b' push origin "$(echo "'")';" --force y`. Real argv (Bash stub and PS 5.1 stub): `<-C><a\nb><push><origin><'';><--force><y>`.
  - Bash and PS: `git -c 'x=a` + LF + `b' push origin "$(echo "'")';" main`. Real argv: `<-c><x=a\nb><push><origin><'';><main>`.
  - Bash: `git -C "a` + LF + `b" push ...` (same tail), and `git -C 'a` + LF + `b' push origin "`` `echo "'"` ``';" --force y` (backticks).
  - PS: the CRLF form `git -C 'a` + CRLF + `b' push ...`.
  - The same gap also produces `git` + LF + `push origin "$(echo "'")';" --force`. That is not a real push, but it is still an AC10 count loss.
  - Fix: check the line of the argument position, not the line of the git word. In the condition, use `plain.nextBad[0] >= plain.nextLf[p]` and `(firstShifter < 0 || firstShifter >= p)`. Since `p >= gitFrom`, this is never weaker than now. I checked this in a scratch copy: every example above asks, every round 5 example still asks, and the everyday allow rows still give no decision. The guard.test.js suite passes on the copy (1873/1873), and fuzz seed 1 exits 0 with the same push exception counts.
  - Tests: add ask rows for the `-C` and `-c` examples above, with force and main, in both tools where they apply. Add a fuzz part that puts a quoted LF in a git option value before push, with a non-plain char on the push line.
  - (confidence 95)

## Minor
- hooks/guard.js:614-616 (the `argEnd` doc comment) still says the shared end is used "only when every char from the git word to the line end is plain". The inline comment at 625-627 now describes a stricter test. Update the doc comment so the two match (and mention the push line once the fix above is in).

## Knowledge candidates
- Argument position vs git word line: a git option value in quotes can hold an LF, so push's own arguments can start on a later line than the `git` word. Line-based checks must use the argument position (seen: this review, Finding).
- Trust test: the shared argument end is used only when the text up to the relevant LF is plain, no `#`, `<<`, `@'` or `@"` comes before it, and git is outside quotes in both readings. Otherwise the fallback end is the later of the quote-aware end and the line end (seen: hooks/guard.js argEnd, round 6).

## Out of scope
- A force token at the end of a quoted nested-shell string gives no decision on BASE and on HEAD: `bash -c 'git push --force'`, `bash -c 'git push -f'`, `iex 'git push --force'`. FORCE_TOKEN's lookahead (`(?:\s|$|\)|")`) does not accept a closing `'`. `bash -c "git push --force"` and `bash -c 'git push --force x'` do ask. This is a real force push that gets no ask, and it is pre-existing. It is worth its own issue.
- A PowerShell here-string whose body holds a `"`, used as push's own argument, gives no decision on BASE and on HEAD: `git push origin @"` + LF + `a"b;` + LF + `"@ --force`. implement.md says no such `@"` case was found. This is one; it sits next to the recorded `@'` limit.
- A multi-line quote on the push line followed by a shift on a later line gives no decision on BASE and on HEAD: `git push origin "a` + LF + `$(echo "'")';" --force x`, and the same with `git clean ... -f x`. BASE never read past the push line, and clean used the same plain end.
- `bash -c 'git push origin x' ; bash -c 'git push origin "a;b" --force'` gives no decision on BASE and on HEAD. This is the same FORCE_TOKEN closing-quote gap as the first item.
