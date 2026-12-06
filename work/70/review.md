# Review #70 (round 3, fix 71fab08)
VERDICT: approve

## Checks
- `node --test hooks/` (HEAD) → 467 tests: 466 pass, 0 fail, 1 skipped
- `node --test hooks/guard.test.js` (HEAD) → 446 pass, 0 fail
- `GUARD_SCRIPT=<round 2 guard.js from 8448ff1> node --test hooks/guard.test.js` → 12 fail, 434 pass. The 12 failures are exactly the new round 3 rows: 10 ask rows (git -C / -c / --no-pager / --git-dir, time, nice, nohup, doas, exec) and 2 allow rows (`git -C repo rm -rf x; ls /`, `time rm -rf x; ls /`). So each one is a real regression test.
- `GUARD_SCRIPT=<BASE guard.js> node --test hooks/guard.test.js` → 25 fail, 421 pass (the #70 rows, as expected)
- Base-vs-head deny fuzz, same generator as rounds 1–2 (both guard.js copies loaded in-process): 200 000 commands → 5 303 unique BASE-deny/HEAD-not-deny cases. All of them are explained: 1 880 are S3 (unquoted PowerShell `*>`; replacing it with `2>` restores deny) and 3 423 are S2 (joining the separator restores deny). 0 are unexplained. An independent bare-word check (only sudo/env/command/git/time/nice/nohup/doas/exec before the delete word, which is unquoted and not next to `=`) finds 0 non-bare cases once tokenizer artifacts (`hi;rm` with no space) are removed.
- Prefix-word fuzz (new): 150 000 commands mixing the new prefixes and git options with stored words (`R=rm`, `alias`, `Set-Alias`, `function nohup {…}`, `git -c alias.x=!rm`, `git -C rm`) before and after separators → 4 015 BASE-deny/HEAD-not-deny cases. Every one goes back to deny when its separators are joined, so they are all S2. The ones that also contain a stored word are fuzz artifacts: `x -rf /` for a Remove-Item alias (PowerShell rejects `-rf`), or `!rm` used as a command name. A real stored delete still denies on HEAD.
- Targeted probes (44), BASE / round 2 / HEAD:
  - Wrappers with stored words still deny: `alias x='rm -rf'; nohup x /`, `alias x='rm -rf'; exec x /`, `R=rm; nohup $R -rf x; ls /`, `R=rm; exec $R -rf x; ls /`, `R=rm; time $R -rf x; ls /`, `nohup x=rm; $x -rf /`, `nohup rm -rf x; R=rm; $R -rf /`.
  - PowerShell: `Set-Alias x Remove-Item; time rm -rf y; x -Recurse -Force C:\` and `git -P rm -rf x; Set-Alias x Remove-Item; x -Recurse -Force C:\` deny.
  - git config aliases: `git -c alias.x='!rm -rf /' x`, `git -c alias.x='!rm -rf' x /`, `git -c alias.x=!rm x -rf /`, `git -c alias.x=!rm x; git x -rf /`, `git -c alias.x=!rm status; git x -rf /` and `git -c alias.x='!rm' -C repo x -rf /` deny. Several of these were allow on BASE. `git -c alias.rm=!rm rm -rf x; ls /` also denies (git ignores aliases that shadow builtins anyway).
  - `exec rm -rf x; rm -rf /`, `nice rm -rf /`, `time sudo rm -rf ~`, `doas rm -rf /*`, `exec rm -rf /`, `git -C / rm -rf .` and `git -C repo rm -rf . && rm -rf ~` deny.
  - The only BASE-deny/HEAD-allow probes are S2 (`git -C rm -rf x; ls /`, where `rm` is the directory and nothing deletes; `nohup rm -rf x & ls /`) or the extras documented in design.md.
- Ask/allow → deny, exhaustive over 27 bare-shaped first commands × 6 separators × 13 second commands × an optional third (Bash and PowerShell). All plain wrappers (time, nice, nohup, doas, exec, sudo nice, time sudo) and git global-option forms (-C, -c a=b, -P, --no-pager, --bare, --git-dir=, --work-tree x) → 0 deviations. The only deviations are `A=1 rm …`, `env A=1 rm …` and `sudo -u bob rm …`. These are non-bare words, so they fall under the accepted design.md deviation, and they become deny only when a later command has a root/home/wildcard target plus -r/-f flags.
- Random ask fuzz (60 000 git/rm mixes): every ask-lost case falls in the accepted class (`echo rm`, `R=rm`, `alias`, `docker rm`, `npm rm`, `git commit -m "rm x"`, `Get-Help Remove-Item`, `nice -n 5`) or the quoted git -c value (Minor 1).
- 500 KB timing, end to end via spawnSync: 9 new shapes (git `-c a=b` chain, `a=b=b…` value chain, `-C r` chain, huge `--git-dir=`, `-P --no-pager` chain, wrapper chain, separators + git options in Bash and PowerShell, huge `--namespace=` word) → worst 187 ms. Round 2 shapes re-run → worst 266 ms (limit 2 s).
- Lint/build: the project has none.

## Spec
- Round 2 Important (a): git global options and exec-now wrappers keep command position → met. hooks/guard.js:223-227 and :263-271. Values (`-C <path>`, `-c name=value`, including `=`-split words) and flag forms stay in the prefix. No false negative was found (see probes above).
- Round 2 Important (b): ask rows pinned → met. hooks/guard.test.js:450-462. All of them are red on round 2 and green now.
- Round 2 Important (c): the docker/npm/quoted-rm class is recorded as an accepted S5 deviation → met. work/70/design.md "Accepted S5 deviations (round 3)", plus a pinned row `docker rm -f web; cp -r conf .` → deny (guard.test.js:465).
- Minor (cmdPos comment) → fixed (guard.js:252).
- Minor (git prefix rows) → fixed (guard.test.js:448-449).
- Minor (RM const and timing rows placement) → fixed (moved into the task 2 section, guard.test.js:408-410).
- Minor (unpinned extras) → fixed (documented in design.md).
- S1 / AC1, AC2 → met (worst 266 ms)
- S2 / AC3, AC4, AC5 → met
- S3 / AC6, AC7 → met
- S4 / AC8, AC9 → met
- S5 / AC10 → met:
  - No BASE deny turns into allow outside the intended S2/S3 classes and the documented extras.
  - ask→deny and allow→deny happen only for non-bare delete words, which design.md now accepts explicitly.
  - The existing ask row's shape holds with git global options and wrappers.

## Findings
none

## Minor
- hooks/guard.js:266 A quoted `git -c` value ends the prefix. `git -c user.name="A B" rm -r . && git push -f` and `git -c user.name='A' rm -r . && git push -f` are ask on BASE and deny on HEAD. This fails closed, and it is rare in practice.
- work/70/design.md "Accepted S5 deviations" Its examples name only docker/npm/quoted `rm`. Assignment and option prefixes (`A=1 rm …`, `env A=1 rm …`, `sudo -u bob rm …`, `nice -n 5 rm …`) fall under the same definition but are not named.

## Knowledge candidates
- Prefix words: words that keep command position for the next word (sudo, env, command, git and its global options, time, nice, nohup, doas, exec); none of them stores a word for later (seen: hooks/guard.js:223-227)
- Accepted S5 deviation: a non-bare delete word (docker rm, npm rm, quoted rm) keeps its run open across separators and fails closed, even where BASE asked or allowed (seen: work/70/design.md)

## Out of scope
- Round 2 out-of-scope items still apply unchanged: `xargs rm` / `find -exec rm` with the target before the delete word, `find / -delete`, en-dash parameters, `${HOME}`, pipeline input to Remove-Item, cmd `C:\\` / `C:\.` / `C:\*`, the `ri`/`del`/`erase` aliases, and the quadratic `dd` regex (hooks/guard.js:125).
