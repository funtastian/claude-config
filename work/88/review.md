# Review #88 (round 7)
VERDICT: approve

## Checks
- `node --check hooks/guard.js` → ok. The project has no lint or build step.
- `node --test hooks/` → 1914 tests: 1913 pass, 0 fail, 1 skipped (the existing status-line skip).
- `node work/88/fuzz.js git:245a4eb hooks/guard.js 100000 <seed>` → exit 0 for all three seeds. Counts are push exception / other ask->no decision / deny changes:
  - seed 1: Bash 207/0/0, PowerShell 236/0/0. Nested-shell part: 0 losses. Quoted-LF-before-push part: 40000 cases, 0 losses.
  - seed 2: Bash 208/0/0, PowerShell 265/0/0. Nested-shell part: 0 losses. Quoted-LF-before-push part: 0 losses.
  - seed 3: Bash 211/0/0, PowerShell 251/0/0. Nested-shell part: 0 losses. Quoted-LF-before-push part: 0 losses.
  - These match implement.md.
- The new fuzz part was checked against the round 6 code: `node work/88/fuzz.js git:245a4eb git:9221fc4 20000 1` → quoted-LF-before-push part: 5772 of 8000 cases lose an ask, exit 1. So the part does catch the round 6 Critical.
- `node work/88/timing.js` → 9 shapes of 450-510 KB, 191-383 ms each (run after the tests and the fuzz). All are under 2 s. Exit 0.
- Probe harness (in-process, BASE 245a4eb vs HEAD, about 160 hand-made forms in both dialects, LF and CRLF) → results under Spec.
- Real PowerShell 5.1 with a `git` stub function: `[a;b]`, `x=[;]`, `a,';'`, `don't;x'` and `x <# ' #> 'a;b'` split where the readings say they do.

## Spec
- Round 6 Critical (the trust test checked the git word's line, not push's argument position) → fixed. guard.js:631-632 now uses `plain.nextLf[p]` and `firstShifter >= p`. Every round 6 example asks on HEAD in its dialect, with force and with main: `-C 'a`+LF+`b'`, `-c 'x=a`+LF+`b'`, `-C "a`+LF+`b"`, `--git-dir='a`+LF+`b'`, a double LF, the CRLF forms, and the Bash backtick tail. That is 47 Bash and 39 PowerShell rows. The same holds after an earlier `git status` line or an `echo 'x;'` line. guard.test.js has "Round 7" ask rows for these.
- Round 6 Minor (stale `argEnd` doc comment) → fixed in the doc comment at 616-619. The inline comment is still stale (see Minor).
- SM hunt list. None of these loses an ask outside the push exception:
  - Positions between git and p: option values with quotes or separators (`-c 'x=a;b'`, `-c "x=a|b"`, `-c x='a&b'`, `-C 'a b;'`, `-c "x=it's"`, `-c x="a'"`, `-C ';'`, `-c 'x=#y'`, `-c x=a<b`, `-c 'x=<<E'`, `-c "x=@'"`). Each one is followed by a `$(...)` tail with force, by `'a;b' --force`, and by `"a|b" main`, and all ask. The only losses in this group are `git <opt> push origin x; tail -f log` (and the quoted-LF variants of it). There the `-f` comes after push's own arguments, so this is the intended push exception and the everyday false ask the issue asks to remove.
  - `git` + LF/CRLF + subcommand (`git`+LF+`push origin "$(echo "'")';" --force`, `git `+LF+`push origin 'a;b' --force`, tab + LF + main) → all ask.
  - PowerShell backtick continuation before p (`git -C x `` + LF/CRLF + `push ...`, `git `` + LF + `push ...`, `git -C "a`+LF+`b" `` + LF + `push ...`), and after p (`git push origin x `` + LF + `--force`) → all ask. The Bash backslash + LF forms also ask. Bash backslash + CRLF is not a continuation in Bash (the CR is escaped and the LF ends the command), and those forms give no decision on BASE too.
  - Nested git via alias: `git -c alias.x='!git push origin --force x' x`, `"alias.x=!git push origin 'a;b' --force"`, `alias.x=!git push origin 'a;b' --force` (a real outer push), the `$(...)` tails inside the alias, and the alias with a quoted LF → all ask. The inner git sits inside a quote, so the fallback end (which includes the line end) is used. The nested forms that give no decision (`'!git push origin "a;b" --force'`, the `f() { ...; }` form) give no decision on BASE too: this is the round 6 FORCE_TOKEN closing-quote item (Out of scope).
- Reasoning check: a loss against BASE needs HEAD's trusted end to come before the first line end after p. When the trusted test passes, every char up to p's line end is plain and nothing before p can hide a quote. In that case the plain and shell readings match the real shell's quoting, and any term they find before that LF is a real one. Past that LF, HEAD reads at least as far as BASE did, because BASE stopped at the first line end. For the other rules, HEAD's `nextTerm` is the max of BASE's table and the shell reading, so it is never earlier than BASE.
- AC1-AC10 → met. The suite is green, and the test diff only adds rows.
- Everyday commands → met. `git push origin feature; tail -f log` and `git <opt with quoted LF> push origin x; tail -f log` give no decision.
- Nothing unrequested was added.

## Findings
- none

## Minor
- hooks/guard.js:626-628 (inline comment in `argEnd`) still says "every char from the text start to the git line's LF is plain" and "nothing before the git word can hide a quote char". The code now checks p's line and the span before p. Reword it so it matches the doc comment at 616-619.

## Knowledge candidates
- Argument position vs git word line: a git option value in quotes can hold an LF, so push's own arguments can start on a later line than the `git` word. Line-based checks use the argument position p (seen: hooks/guard.js argEnd, round 7).
- Trust test: the shared argument end is used only when every char up to p's line end is plain, no `#`, `<<`, `@'` or `@"` comes before p, and git is outside quotes in both readings. Otherwise the end is the later of the quote-aware end and the line end (seen: hooks/guard.js argEnd).

## Out of scope
- A quoted first checkout argument that holds a separator hides a later force flag, on BASE and on HEAD: `git checkout 'a|b' -f y` gives no decision in both tools, while `git checkout 'a b' -f y` and `git checkout x -f y` ask. This is pre-existing (checkout argument reader) and worth its own issue.
- FORCE_TOKEN closing-quote gap (already listed in round 6): `git -c alias.x='!git push origin "a;b" --force' x` and `git -c 'alias.x=!f() { git push origin "a;b" --force; }; f' x` give no decision on BASE and on HEAD.
- The round 6 out-of-scope items (here-string `@"` with a `"` in its body, a multi-line double quote on the push line followed by a shift) are unchanged and still pre-existing.
