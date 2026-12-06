# Review #70 (round 2, fix 8448ff1)
VERDICT: changes-requested

## Checks
- `node --test hooks/` (HEAD) → 452 tests: 451 pass, 0 fail, 1 skipped
- `node --test hooks/guard.test.js` (HEAD) → 431 pass, 0 fail
- `GUARD_SCRIPT=<round 1 guard.js from 048b4ea> node --test hooks/guard.test.js` → 10 fail, 421 pass. The 10 failures are exactly the new F1/F2/F3 deny rows, so each one is a real regression test.
- `GUARD_SCRIPT=<BASE guard.js> node --test hooks/guard.test.js` → 21 fail, 410 pass (the #70 rows, as expected)
- Base-vs-head differential fuzz, same harness and generator as round 1 (both guard.js copies loaded in-process): 200 000 random rm / Remove-Item / cmd rd / PS rd commands → 4 894 unique BASE-deny/HEAD-not-deny cases (round 1: 20 416). All of them are explained:
  - 1 930 go away when every `*>` is replaced by `2>`. These are unquoted PowerShell `*>` in clean text (intended, S3). An independent check found none where the `*>` sits inside quotes or in unclean text.
  - 2 964 go away when the separator after the delete is removed (intended, S2). An independent check (tokens before the delete word in its segment are only sudo/env/command/git, and the word is unquoted and not next to `=`) finds 0 cases where the delete word was not bare.
  - 0 left over. The variable/alias class (round 1 F2) is gone.
- Round 1 targeted probes (45) re-run → F1 rows deny; F2 rows deny; `R=rm; $R -rf /` and `$c = 'rm'; & $c -r -fo C:\` now deny too (BASE allowed them). The only BASE-deny/HEAD-allow probes left are the ones already noted in round 1 (`rd /s /q x` NL `C:`, `x --rm -rf /`, `pwsh -c:rm -rf /`, redirect-adjacent separators).
- Round 2 probes (≈110: git prefix, subshells, `&` background, newline, PowerShell `;`/pipeline/newline, `xargs rm`, `find -exec rm`, stored or aliased words via `alias`/`Set-Alias`/`New-Alias`/`sal`/`Set-Item alias:`/`gcm`/`printf -v`/`hash -p`/`ln -s`/`cp /bin/rm`/`set --`/`trap`/`export`) → no new false negative. Every BASE deny still denies, apart from harmless S2-class cases (`git rm -rf x; ls /`, `rm -rf x & ls /`) and `$_` cases where `$_` is the harmless last argument `x`.
- BASE ask preservation fuzz (40 000 git/rm mixes) → 2 744 unique BASE-ask/HEAD-deny cases (see finding 1). 926 unique BASE-allow/HEAD-deny cases.
- 500 KB timing, end to end via spawnSync on the HEAD guard: round 1's 40 shapes (worst 157 ms) plus 14 new shapes (huge and many `/s/q` switch words, 500 KB of `sudo `/`git ` prefixes, separators with huge words, repeated stored rm/ri, quoted `*>` runs, `=`-adjacent rm) → worst 204 ms (limit 2 s).
- Lint/build: the project has none.

## Spec
- Round 1 F1 (`*>` exempt inside quotes) → fixed. hooks/guard.js:252 now needs `clean && quote === null`. 3 deny rows fail on round 1 and pass now. The AC6 rows still allow.
- Round 1 F2 (stored/aliased delete word closed at a separator) → fixed for false negatives. Only a bare command-position word closes (guard.js:253-256, 268-271). Five deny rows fail on round 1 and pass now, and the fuzz has no variable/alias class left. The rule is broader than needed, though, and changes ask/allow decisions (finding 1).
- Round 1 F3 (rd switch word longer than 16 characters) → fixed. guard.js:188 has no length cap. Two deny rows. Timing holds (≤ 127 ms on a 500 KB switch word).
- Dev addition: `git` in PREFIX_WORDS → no false negative found. `git rm` is git's own subcommand: git ignores aliases that shadow builtins, and git stores nothing that runs after the separator. These all deny: `git rm -rf x; rm -rf /`, `git rm -r -f x | Remove-Item -Recurse -Force C:\`, `git config alias.x !rm; git x -rf /`, `git config alias.x '!rm -rf'; git x /`, `git -c alias.x=!rm x -rf /`. The addition is needed so the existing ask row `git rm -r --cached . && ... && git push -f` (guard.test.js:368) keeps its decision (AC10), so it is not scope creep.
- S1 / AC1, AC2 → met (worst 204 ms)
- S2 / AC3, AC4, AC5 → met
- S3 / AC6, AC7 → met (quoted `*>` now denies)
- S4 / AC8, AC9 → met
- S5 / AC10 → the first half holds: every BASE deny still denies, and the suite is green. The second half is wrong: the change turns ask decisions into deny, and allow decisions into deny, for inputs outside the listed false positives (finding 1).

## Findings
- [Important] hooks/guard.js:223, :253-256 Any delete word that is not the first word of its segment after sudo/env/command/git makes its run stay open across every later separator. That run then collects recursive and force flags and a target from unrelated commands. S5 says "every existing deny and ask decision keeps holding; the only decisions that change are the false positives listed above becoming allow". HEAD breaks that for ordinary, non-storing shapes:
  - Ask becomes deny on the existing ask row's own shape with git global options. `git -C repo rm -r --cached . && git add . && git commit -m x && git push -f`, `git -C repo rm -r --cached . && git push -f` and `git -c core.x=y rm -r . || git push -f` are ask on BASE and deny on HEAD. This project's own convention is `git -C` rather than `cd`.
  - Ask becomes deny with wrappers: `time rm -r x; git add . && git commit -m x && git push -f`.
  - Allow becomes deny: `docker rm -f web; cp -r conf .`, `npm rm left-pad && cp -r -f dist .`, `pnpm rm foo && rsync -rf a .` (Bash), and `npm rm left-pad; Copy-Item -Recurse -Force dist .` and `docker rm web; Get-ChildItem -Recurse -Force .` (PowerShell). All five are allow on BASE and round 1, and deny on HEAD.

  Fix:
  - (a) Treat git's global options as part of the prefix: `-C <path>`, `-c <name=value>`, `--git-dir[=…]`, `--work-tree[=…]`, `--no-pager`/`-P`. Treat exec-now wrappers that store nothing the same way: `time`, `nice`, `nohup`, `doas`, `exec`. Then `git -C repo rm …` and `time rm …` are bare. None of these store a word for later, so no false negative opens. A word next to `=` stays non-bare.
  - (b) Pin `git -C repo rm -r --cached . && git push -f` → ask and `time rm -r x; git add . && git push -f` → ask.
  - (c) The remaining class (`docker rm`, `npm rm`, a quoted `rm` in a message) is the price of failing closed on stored words. Record it in design.md as an accepted S5 deviation under the FN-over-FP stance, with one pinned row such as `docker rm -f web; cp -r conf .` → deny, so the decision is explicit rather than accidental.

  (confidence 85)

## Minor
- hooks/guard.js:245 The `cmdPos` comment says "apart from sudo / env / command prefixes", but PREFIX_WORDS (:223) also has `git`.
- hooks/guard.test.js:438-445 No row pins the `git` prefix directly (for example `git rm -rf x; rm -rf /` → deny, `git rm -rf x; ls /` → allow). It is only covered indirectly through the ask row at :368.
- hooks/guard.test.js:410,434-435 (round 1, still open) `const RM` and the rm AC2 timing rows sit after the task 5 section.
- work/70/design.md (round 1, still open) The unpinned S5 extras `rd /s /q x` NL `C:` → allow and `x --rm -rf /` → allow are still undocumented.

## Knowledge candidates
- Bare delete word: a delete word in command position (first word of its segment after the prefix words sudo/env/command/git), unquoted, not next to `=`, in clean text; only its run may close at a separator (seen: hooks/guard.js:223-256)
- Prefix words: words that keep command position for the next word (sudo, env, command, git) (seen: hooks/guard.js:223)
- Rule "S5 is two-way": for guard changes, ask→deny and allow→deny changes outside the listed cases count as S5 deviations too, not only deny→allow (seen: work/70/plan.md S5)

## Out of scope
- `echo / | xargs rm -rf` and `find / -exec rm -rf {} +` are allowed by BASE, round 1 and HEAD. The target comes before the delete word or arrives by pipeline. hooks/guard.js:224 (scan order).
- `find / -delete` is allowed by BASE and HEAD (no delete word).
- Round 1 out-of-scope items still apply unchanged: en-dash parameters, `${HOME}`, pipeline input to Remove-Item, cmd `C:\\`/`C:\.`/`C:\*`, the `ri`/`del`/`erase` aliases, and the quadratic `dd` regex.
