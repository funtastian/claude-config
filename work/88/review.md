# Review #88 (round 3)
VERDICT: changes-requested

## Checks
- `node --check hooks/guard.js` → ok. The project has no lint or build step.
- `node --test hooks/` → 1797 tests: 1796 pass, 0 fail, 1 skipped (the existing status-line skip).
- `node work/88/fuzz.js git:245a4eb hooks/guard.js 100000 <seed>` → all three seeds exit 0. Each row gives push exception / other / deny changes:
  - seed 1: Bash 529/0/0, PowerShell 886/0/0
  - seed 2: Bash 542/0/0, PowerShell 911/0/0
  - seed 3: Bash 537/0/0, PowerShell 948/0/0
  - These match implement.md.
- `node work/88/timing.js` → 9 shapes of 450-510 KB, 158-320 ms each (all under 2 s). Exit 0.
- Probe harness, BASE (245a4eb) vs HEAD in process, about 60 hand-made push forms (see Spec and Findings).
- Real-shell argv check: `argv.js` stood in for git and printed the argv it received. It ran under Git Bash and Windows PowerShell 5.1, for every HEAD loss listed under Findings.

## Spec
- AC1-AC5, AC7, AC8 → met. The suite is green, and the round 3 test diff only adds rows.
- AC6 → met for the listed rows. The round 2 Critical examples now ask on HEAD in both dialects:
  - `"$(echo "a;b")"`, ``"`echo "a;b"`"``
  - `${x:-a;b}`, `<( )`, `>( )`
  - the case pattern `)`
  - PS `{a; b}`, `@{a=1; b=2}`, `( )` and `@( )`
  - Bash and PS continuation lines that are followed by a quoted substitution
- AC9 → met (suite rows plus timing.js).
- AC10 → met as the fuzz script measures it. The generator cannot produce the forms in the Finding.
- Scope: "No ask turns into no decision, except `git push` calls whose every force token and every main/master token lies after the end of push's own arguments" → **wrong**. The Finding lists forms where the token is still inside push's arguments as the shell reads them. The guard's end sits at a character that is not a separator in that shell.
- plan.md Revisions now records the `-uf` / `+refspec` scope and the fail-closed push end. This fixes round 2 Minor 1. The implementation matches that entry: the PS backtick is not an opener (hooks/guard.js:576-591).
- Nothing unrequested was added.

## Findings
- [Critical] hooks/guard.js:576-591 (`pushEnd`) with hooks/guard.js:72-91 (`termTable`): there are still push forms that ask on BASE and get no decision on HEAD. In each one, the character where the shared argument end stops is not a separator in the real shell, and no opener follows push. So push takes the early `argEnd`, but git receives the force or main word. Each form below was checked in the real shell:
  - Bash `>|` (noclobber redirection): `git push origin feature >| out --force` gives `<push><origin><feature><--force>`. `2>| out --force` and `>|out main` behave the same. `termTable` ends at every unhidden `|`.
  - Bash `#` that does not start a word, so it is not a comment:
    - `git push origin x\ #y --force` gives `<x #y><--force>`. The escaped space hides nothing in `termTable`, which tests the raw previous char with `/\s/`.
    - An escaped tab behaves the same.
    - NBSP, VT and FF before `#` also behave the same: `x #y --force`, `x\u000b#y --force`, `x\f#y main`. Bash splits words only at space, tab and newline.
  - PS backtick-escaped space before `#`: `` git push origin x` #y --force `` gives `<x #y><--force>`. A real PS space or NBSP before `#` does start a comment, and HEAD is right for those.
  - PS stop-parsing token `--%`: the rest of the line up to a `|` or a newline is passed literally. These cases show it:
    - `git push --% origin x; --force` gives `<x;><--force>`.
    - `… x #y --force` gives `<x><#y><--force>`.
    - `… x & --force` gives `<x><&><--force>`.
    - `git push --% origin x; main` and `git --% push origin x; --force` also lose their ask.
  - PS typographic quotes: PowerShell reads `‘ ’ ‚ ‛` as single quotes and `“ ” „` as double quotes.
    - `git push origin ‘a;b’ --force` gives `<a;b><--force>`.
    - `“a;b” --force` and `„a;b” main` behave the same.
    - `‘a'';b’ --force` gives `<a';b><--force>`.
  - Fix: fail closed for push in these cases. Either option works:
    - (a) Widen the opener check in `pushEnd`. Fall back to the line end when any of these lie between push and the line end:
      - Bash: `>|`, an escape char followed by whitespace, or a `#` whose previous char is not an unescaped space or tab.
      - PS: `--%`, any of U+2018-U+201E, or a backtick followed by whitespace.
    - (b) Make `termTable` / `shellHidden` widen the end in the same cases. This only adds asks to the other rules, so it also fails closed.
  - Tests: add ask rows for each example above, force and main. Add `>| x`, `\ #y`, PS `` ` #y ``, `--%` and the typographic-quote spans to the fuzz parts, so AC10 can see them.
  - (confidence 90)

## Minor
- work/88/fuzz.js:106: `pushTag` splits at `[\r\n]` for both dialects. Bash does not treat a lone CR as a line end (`git push origin x\r--force` passes `x\r--force` as one word, so HEAD is right there). The current generator only emits CR inside `\r\n`, so the tag is not wrong today.

## Knowledge candidates
- Push end (`ctx.pushEnd`): the shared argument end, unless a nesting opener (Bash backtick, `(`, `{`; not the PS backtick) follows push on its line. In that case push reads to the line end, as BASE did (seen: hooks/guard.js:576-591, plan.md Revisions).
- Push exception (round 3 form): a push whose force and main/master tokens all lie after push's own arguments, with no nesting opener after push on its line (seen: work/88/fuzz.js:106, implement.md).
- Real-shell argv check: run the command with a stub that prints its argv in place of git, under Git Bash and Windows PowerShell, to show which words git really receives (seen: review rounds 2 and 3).

## Out of scope
- The same non-separator stops also cut the shared argument end for clean, checkout and reset. Examples: `git clean src >| out -f`, `git clean src\ #y -f`, PS `git clean src --% x; -f`, PS `git clean src ‘a;b’ -f`, `git reset HEAD~1 >| out --hard`. All of these give no decision on BASE and on HEAD, because #86 introduced `termTable` with these gaps. They are not a regression from this change. Fix (b) above would close them too.
- PS here-strings (`@"` … `"@ --force`) and `Start-Process git -ArgumentList '… --force'` give no decision on BASE and on HEAD. This is pre-existing.
