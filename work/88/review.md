# Review #88
VERDICT: changes-requested

## Checks
- `node --test hooks/` → 1747 tests, 1746 pass, 0 fail, 1 skipped (the existing status-line skip).
- `GUARD_SCRIPT=<BASE 245a4eb guard.js> node --test --test-name-pattern="#88|88 " hooks/guard.test.js` → 93 tests, 75 fail on BASE. The regression rows (AC1 block comments and escaped quotes, AC2 to AC5 read words and escaped separators) fail without the change. The 18 that pass on BASE are the plain push asks, the known-limit rows and the timing rows.
- `node work/88/fuzz.js <BASE guard.js> hooks/guard.js 100000 1` → Bash: push exception 901, other 0, deny changes 0, no decision→ask 16075, reason changes 229. PowerShell: push exception 976, other 0, deny 0, no decision→ask 17675, reason changes 283. Exit 0.
- Same command with seed 2 → Bash 929 / other 0 / deny 0; PowerShell 1001 / 0 / 0. Exit 0.
- Same command with seed 3 → Bash 865 / other 0 / deny 0; PowerShell 1043 / 0 / 0. Exit 0.
- Independent check of the push exceptions. I ran each exception command in a real shell, with `git` stubbed to log its argv, every other command stubbed and PATH emptied, then checked whether `git push` received `--force`, `-f` or a main/master word.
  - Bash, seed 1: 901 commands; push ran in 478 and failed to parse in 423. In **2** of them push really received the token.
  - Bash, seed 2: 929 commands. Again **2** received the token.
  - All 4 have the same cause: a Bash backtick substitution holding `|` or `;` before the token, e.g. ``git push `| "a`" ; " -f`` → argv `push | " ; " | -f`.
  - PowerShell 5.1, seed 1: 976 commands; push ran in 156 and failed to parse in 820 (5.1 rejects `&&`, `||` and `<`). 0 received the token.
  - Sample exceptions (all with the token after push's own end): `git push src x b/c.txt |  make -f Makefile`, `git push #  main` + newline, `git push $'origin' 2>&1 ;  grep -f pats`, `git -C x push ;  --"force" ;  git log --force`, PS ``git push `; -u a.js; tail -f log``, PS `cd x` + newline + `git push #  master main '-f'`.
- work/86/fuzz.js claim: `node work/86/fuzz.js <BASE> hooks/guard.js 100000 1` → Bash: other 1363; PowerShell: other 1428; deny 0; exit 1. All 2791 "other" losses are `git push` commands. The Bash exec check of the 1363 found 0 with a token inside push's real arguments. The claim holds; implement.md cites only the Bash count.
- 500 KB timing, BASE vs HEAD, in process (HEAD max 658 ms):
  - nested ``git $( git $(``, `git $(git $(…--hard`, ``git "$( git ``, ``git `git ``, PS `git ( git (` and `<#`;
  - Bash `\"`, `\;` + `-f`, backslash-newline, `\-q` + `--ha\rd`, `$'-q'`;
  - PS ``-`q``, `` `; `` + `--force`, `<# n` + newline + `#>`;
  - Bash `$'`, `re"set`, `push "`, `-C x`, `git ` repeated.
  - All decisions are as expected.
- Everyday git (54 rows, both tools), e.g. status, log, diff, add, commit -m with -f/--hard text, push -u origin feature, pull/fetch/merge/rebase main, stash/pop/list, branch -d, restore --staged, reset --soft, clean -n, worktree add, escaped file names → no decision on HEAD. The only changes from BASE are the intended AC6 false-ask removals.

## Spec
- AC1 block comments and escaped quotes keep the arguments open → met (guard.js shellHidden:94, walk block-comment skip, argWord `cm`; tests `#88 PowerShell ask`/`#88 Bash ask` rows; all red on BASE).
- AC2 partly quoted options in every git rule → met (read pass in walk, readArgs per rule; rows for clean, reset, branch, checkout, switch, restore and push on both tools, plus Bash `"-"f`, `"--"hard`).
- AC3 Bash `$'..'`, backslash, PS backtick → met (readWord; rows present).
- AC4 subcommand names, stash, `checkout .` → met (names + branchForceRead / stashDropRead / dotDiscardRead; rows present).
- AC5 escaped separators → met (shellHidden hides escaped chars; rows present).
- AC6 push reads its own arguments → met for the listed rows. **Wrong** for the scope line "forms inside push's arguments keep asking": a command substitution holding `|` or `;` now ends push's arguments early (see Findings).
- AC7 safe spellings stay quiet; no existing row edited → met (0 removed lines in guard.test.js; full suite green).
- AC8 known-limit rows → met (`-$f` on both tools, `$'\x2d-hard'`, `$'\055f'`, labelled "known limit").
- AC9 500 KB rows within 2 s → met (5 shapes in the suite; my adversarial set all < 0.7 s).
- AC10 fuzz: 0 non-exception losses, 0 deny changes → met as the fuzz script measures it (seeds 1 to 3). The plan's exception holds only for tokens "after the end of push's own arguments". Real-shell checks and the Critical finding show losses where the token is inside push's arguments; the generator has no `$( )`, PS `( )` or same-dialect backtick parts, so it cannot see them.
- Scope "No ask turns into no decision, except `git push` calls whose every force token and every main/master token lies after the end of push's own arguments" (plan Scope; user answer Q2 "only those false asks may go away") → **wrong** (see Findings).

## Findings
- [Critical] hooks/guard.js:94-114 (shellHidden) and the push rules at hooks/guard.js:601-604. Push now stops at the shared argument end, and that end treats a `|` or `;` inside a command substitution as the end of push's arguments. BASE asked on these forms; HEAD gives no decision. git really receives the token (bash check: `git push origin $(echo feat | tr -d x) --force` → argv `<push><origin><feat><--force>`). Rows that lose their ask:
  - Bash `git push origin $(git branch --show-current | tr -d x) --force`
  - Bash ``git push origin `echo x; true` --force``
  - Bash `git push origin $(git branch --show-current | head -1) main`
  - PS `git push origin (git branch --show-current | Select-Object -First 1) --force`
  - PS `git push origin $(git branch --show-current | Select-Object -First 1) --force`
  - PS `git push origin $(git branch --show-current; '') --force`

  These are non-obfuscated spellings, so a real force push or push to main now runs without a prompt. This breaks the plan's push exception ("only those false asks may go away").

  Fix: in the shell reading (`shellHidden`), hide the text inside `$( … )` in both dialects (nesting depth, quotes respected inside), inside Bash backtick pairs, and inside PowerShell `( … )` subexpressions. The argument end is the later of the plain and shell readings, so this only extends ends: other rules can only gain asks, and it stays one linear pass.

  Tests: add AC6-style ask rows for the six commands above. Add `$(a | b)`, `` `a; b` `` and PS `(a | b)` parts to work/88/fuzz.js, so AC10 covers them.

  (confidence 90)

## Minor
- hooks/guard.js:575 The comment "Start of the nearest `#>` at or after p, or -1 (PowerShell block comment end)." sits above `readWords` but describes `cmtClose` (guard.js:598); move it.
- work/88/implement.md "BASE = `git show 47f8ad5:hooks/guard.js`" is stale after the rebase onto 245a4eb. The fuzz counts against 245a4eb are identical, so only the note is off.
- work/88/implement.md cites only the Bash count (1363) for the work/86/fuzz.js run; PowerShell has 1428 "other" losses, also all push.

## Knowledge candidates
- GUARD_SCRIPT: environment variable that makes hooks/guard.test.js run against another guard file. It is the way to show that a regression row fails on BASE without checking out BASE. (seen: hooks/guard.test.js:6)
- Shared argument end and substitutions: the shared argument end (`buildArgIndex`) does not model command substitutions (`$( )`, Bash backticks, PS `( )`), so a separator inside one ends the outer git command's arguments. (seen: guard.js:94-130, this review)
- Push exception: the only ask→no-decision change the #88 fuzz may show, a `git push` whose every force and main/master token lies after push's own arguments. (seen: plan.md Knowledge candidates, work/88/fuzz.js pushTag)

## Out of scope
- `git clean $(echo x | cat) -f` and ``git clean `echo x | cat` -f`` already give no decision on BASE: the same substitution gap in the shared argument end from #86. The same applies to checkout, restore, switch and reset. It is pre-existing for those rules; the Critical fix above would close it for them too as a side effect.
- Push force still misses `-uf` and `+feature` refspecs (FORCE_TOKEN); already in plan Findings.
