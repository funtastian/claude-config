# Review #88 (round 2)
VERDICT: changes-requested

## Checks
- `node --test hooks/` → 1774 tests, 1773 pass, 0 fail, 1 skipped (the existing status-line skip).
- `node --check hooks/guard.js` → ok. The project has no lint or build step (no package.json).
- `node work/88/fuzz.js <245a4eb guard.js> hooks/guard.js 100000 <seed>` (push exception / other / deny changes):
  - seed 1: Bash 754/0/0, PowerShell 1054/0/0
  - seed 2: Bash 796/0/0, PowerShell 1061/0/0
  - seed 3: Bash 750/0/0, PowerShell 1095/0/0
  - All three exit 0, and the counts match implement.md.
- `GUARD_SCRIPT=<round-1 guard 89cf3d2> node --test --test-name-pattern="#88" hooks/guard.test.js` → 108 tests, 23 fail. The six round-1 Critical rows give no decision on 89cf3d2 and ask on HEAD, so they are real regression rows. The `-uf` and `+refspec` rows also fail on 89cf3d2.
- 500 KB timing, in process, HEAD, 15 shapes (max 602 ms, all < 2 s): `git push $( `, PS `git push ( `, `git push "$( `, ``git $( git ` ``, ``git push ` ``, PS `$( (` + `--force`, `"$(echo "a;b")"` repeated, `${x:-a;b}`, `)` only, `git clean $(a | b)` + `-f`, PS `@{`, `<(`, `git reset "$(` + `--hard`, PS `checkout main (` + `-f`, `git push a a …` + `--force`.
- Round 1 Critical, the six rows → all ask on HEAD (probe harness, both tools).
- Known limit `git checkout $(a | b) -- a.js`: no decision on BASE and on HEAD, in Bash and PowerShell. It is not a regression.
- Spot check of the new push force forms. These all give no decision on BASE and HEAD:
  - `git push -u origin feature` (both tools), `git log --format=+%h` (both)
  - `git push origin feature; echo +x` (both), `… && echo +x`
  - `--set-upstream`, `--follow-tags`, `--force-if-includes`, `--force-with-lease`, `-q`, `-n`, `-v`, `-4`, `-o ci.skip`, `-o 'title=+x'`
  - `v1.2+build`, `a+b`, `--delete`, `-d`, `--tags`, `--all`, `git stash push -m 'wip +1'`
  - `git add -A && git commit -m … && git push`
  - The intended forms (`-uf`, `-fu`, `+feature`, `'+feature'`, `"+feature"`, `+HEAD:feature`, both tools) ask.
- Real-shell argv check (git stubbed to print its argv) for each HEAD loss in Findings. Git Bash and Windows PowerShell 5.1 both pass `--force` to `git push` (output under Findings).

## Spec
- AC1 to AC5, AC7, AC8: still met. There are no edits to existing rows (the round 2 test diff only adds lines), and the full suite is green.
- AC6 "forms inside push's arguments keep asking" → the round 1 rows are now met. Still **wrong** for substitutions inside double quotes and for the other nesting forms (see Findings).
- AC9 500 KB → met (suite rows plus my 15 shapes, max 0.6 s).
- AC10 fuzz, 0 non-exception losses and 0 deny changes → met as the fuzz script measures it. The generator's new SUBSTS parts are all unquoted `$( )`, backticks and PS `( )`, so the generator cannot produce the forms below.
- Scope "No ask turns into no decision, except `git push` calls whose every force/main token lies after push's own arguments" → **wrong**: the forms in the Critical finding still lose their ask.
- Nothing unrequested added → see Minor 1 (`-uf`/`+refspec` was listed as out of scope in plan.md).

## Findings
- [Critical] hooks/guard.js:95-122 (`shellHidden`): the round 1 Critical is only partly fixed. The fix tracks substitution depth only outside quotes. So a `$( )` or backtick substitution inside double quotes is not seen, and a quote inside it closes the outer quote. A separator inside an inner quoted string then ends push's arguments early. The plain reading has the same gap, so the later-of-two end does not help.
  - BASE asks on all of the following; HEAD gives no decision. The real shells confirm that git receives `--force`:
    - Bash `git push origin "$(echo "a;b")" --force` → `<push><origin><a;b><--force>`
    - Bash `git push origin "$(git log -1 --format="%h|%s" | cut -c1-3)" --force` (everyday form: quoted substitution with a quoted format string) → `<push><origin><1|2><--force>` for the stubbed equivalent
    - Bash ``git push origin "`echo "a;b"`" --force`` → `<push><origin><a;b><--force>`
    - PS `git push origin "$(echo "a;b")" --force` → `<push><origin><a;b><--force>`
  - The same class appears in other nesting forms the shell reading does not model. Each one loses an ask from BASE, and the real shells pass `--force`:
    - Bash `${x:-a;b}` and `${x:-a|b}`
    - Bash process substitution `<(echo a; echo b)` and `>(cat; true)` (argv `/dev/fd/63 --force`)
    - PS script block `{a; b}` (argv `a; b --force`)
    - PS hashtable `@{a=1; b=2}` (argv `System.Collections.Hashtable --force`)
    - Bash `$(case x in a) echo a;; esac)`: the `)` of the case pattern closes the depth early.
  - Fix: replace the flat `q`/`depth`/`bt` state in `shellHidden` with a context stack, still one linear pass.
    - In code context, these push a code frame: `$(` (both dialects), Bash `<(`, `>(` and `${`, PS `(`, `@(`, `{` and `@{`. A matching `)` or `}` pops it.
    - In a `"` frame, `$(` (both dialects) and a Bash backtick push a code frame, so a `"` inside starts a fresh quote. The closing `"` pops.
    - A char is hidden when it is inside a quote or the stack holds a code frame.
    - Add a "known limit" row for the case-pattern `)`, or handle `case … esac`.
  - Tests: add ask rows for the four double-quoted forms and for `${x:-a;b}`, `<(a; b)`, PS `{a; b}` and `@{a=1; b=2}`. Add `"$(a "x;y")"` (both tools), ``"`a "x;y"`"`` (Bash), `${x:-a;b}`, `<(a; b)`, PS `{a; b}` and `@{a=1; b=2}` to the fuzz SUBSTS, so AC10 can see them.
  - (confidence 85)

## Minor
- hooks/guard.js:510,561 The push rule now asks on `-uf`/`-fu` clusters and `+refspec`. plan.md lists these under "Out of scope" ("New push forms that are not obfuscation … the SM decides"). The change is sound and the spot check found no false asks on everyday push forms. The scope change is not recorded in plan.md or the issue, though; record the decision there.
- hooks/guard.js:110-113 When git itself sits inside a substitution, its whole text is hidden. So git's arguments run past its own separators to the line end. This gives new false asks, e.g. Bash `x=$(git checkout main 2>&1; rm -f tmp)` (BASE no decision, HEAD ask). It fails closed. The context-stack fix could take the end at the separator on git's own nesting level.
- work/88/implement.md Verification, first bullet: "0 fail, 1 skipped (pre-existing skip)" appears twice.
- Round 1 Minors are fixed: the `cmtClose` comment now sits above `cmtClose` (guard.js:604), the BASE note names 245a4eb, and the PowerShell count of 1428 is cited.

## Knowledge candidates
- Shell reading nesting: the shell reading (`shellHidden`) hides the text of `$( )`, Bash backticks and PS `( )` only outside quotes; a substitution inside `"…"` is not tracked (seen: hooks/guard.js:95-122, this review).
- Push exception: the only ask→no-decision change the #88 fuzz may show, a `git push` whose every force and main/master token lies after push's own arguments (seen: plan.md Scope, work/88/fuzz.js pushTag).
- Round-to-round regression check: run the suite with `GUARD_SCRIPT=<previous round's guard.js>` to show new rows are red on the previous round (seen: hooks/guard.test.js, this review).

## Out of scope
- PS `git clean (echo x | cat) -f` gives no decision on BASE and HEAD: the clean word walk stops at `(` (`isSep`, hooks/guard.js:47). This is pre-existing and the same family as the accepted checkout known limit.
- PS `(git … )` without `$`: in PowerShell, `git push origin (git branch --show-current)` passes the output as one argument; the push word walk does not read into it. This is pre-existing.
