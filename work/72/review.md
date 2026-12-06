# Review #72
VERDICT: changes-requested

## Checks
- `node --test hooks/` → 541 tests, 540 pass, 0 fail, 1 skipped (the skip was already there)
- `node --check hooks/guard.js` → OK (the project has no lint or build setup: no package.json or eslint config)
- Differential probes, BASE (09fe336) vs HEAD guard.js loaded in-process (about 300 hand-written cases plus 300k random token strings in both tools) → no BASE deny or ask got weaker, except the dd case under Minor
- dd enumeration (all token strings up to length 7 over `dd`, space, `\n`, `x`, `of=/dev/`, `a`) vs the old regex `\bdd\s+.*of=/dev/` → 0 over-matches, 412 under-matches (all of the shape "a second dd while armed, then whitespace that holds a newline"; see Minor)
- 25 hostile 500 KB inputs end to end, one spawned guard per input (dd x, `dd \n`, `dd dd`, find/-delete, `{}` unclean find, xargs, `/ |`, `|&`, `${HOME` and `${`, `C:\\x`, one long word, en-dash words, `ri`/`del` repeats, `Where { }` pipes) → worst 233 ms, all under 2 s
- BASE dd regex in-process: 50 KB 573 ms, 100 KB 2242 ms, 200 KB 9132 ms (quadratic). So the AC9 `dd x` timing row really fails without the fix.

## Spec
- AC1 find -delete denied → met (guard.js find branch of markWord; #72 rows; BASE allowed all six)
- AC2 find -exec rm / xargs rm denied → met for the one-line forms (find-run carry at guard.js:279-280, pipe carry at :327-329). Missing when a Bash pipe ends a line (see Findings).
- AC3 harmless find/xargs allowed → met (rows pass; probes confirm)
- AC4 en/em dash and horizontal bar → met (isPsDash in the ri branch; pwsh -c row; `.\build` allowed)
- AC5 `${HOME}` → met (`wj` at guard.js:305; `${HOME}/build` allowed)
- AC6 Remove-Item pipeline carry → met (deny and allow rows pass; `x | Get-ChildItem C:\` stays allowed)
- AC7 drive-root spellings → met (isDriveRoot used in both isTarget and rdx; `C:\\build` and `C:\build\*` allowed)
- AC8 ri/del/erase → met (`del .\file.txt`, `del file.txt`, `del *.tmp` and `Get-ChildItem *.tmp | Remove-Item` allowed)
- AC9 timing → met (six scanTimed rows; my own 25 hostile shapes all under 233 ms)
- AC10 / S9 existing decisions hold → met for the suite. The one weakening the probes found is the dd edge under Minor.
- Regression rows fail without the fix → yes: every AC1-AC8 deny row is allow on BASE (differential probe), and the dd timing row takes about 57 s on BASE by extrapolation.
- Scope creep → none found

## Findings
- [Important] hooks/guard.js:327-329 Pipeline carry is dropped when a Bash pipe ends a line. Bash treats `|` followed by a newline as the same pipeline, but the newline goes to the "any other separator" branch and clears both `pipeTarget` and `stageTarget`. Verified on HEAD, all allowed: `find ~ -print0 |\n  xargs -0 rm -rf` (the line-wrapped form of the AC2 row `find ~ -print0 | xargs -0 rm -rf`), `echo / |\nxargs rm -rf`, `find ~ -name '*.tmp' -print0 |\n  xargs -0 rm -rf`, and the same with `|\r\n`. Long find|xargs pipelines are often wrapped after the `|`. → Keep a flag that is set at a single pipe and cleared at the next word. When a Bash newline arrives while the flag is set, skip the clearing (bare runs may still close). Add deny rows `echo / |\nxargs rm -rf` and `find ~ -print0 |\n  xargs -0 rm -rf`, and the allow row `echo build |\nxargs rm -rf`. (confidence 80)

## Minor
- hooks/guard.js:132-139 ddWritesDevice does not exactly match the old regex, although design task 9 asks for "the same matches". While armed, a second `dd` does not skip its own whitespace run, so a newline in that run disarms. `dd x dd\nof=/dev/sda` and `dd dd \nof=/dev/` were deny on BASE and are allow now. This does no harm in practice (bash ends the command at that newline), but it is a deny→allow change under S9. Fix: test the arming condition on every character, whether armed or not.
- Over-blocking of everyday commands: these were allowed on BASE and are denied now. All of them follow from accepted A1/A2 and the design's "unclean text: any earlier target" rule, so they don't block this review. The user may want to see them at the checkpoint. Find/pipe forms (A2): `find . -name __pycache__ -exec rm -rf {} +`, `find . -name "*.bak" | xargs rm -rf`, `grep -rl foo . | xargs rm -rf`, PS `Get-ChildItem . -Recurse -Include *.tmp | Remove-Item -Recurse -Force`. Unclean-text carry (one `(`, `#`, `{}` or `$(` anywhere, even inside quotes, plus a `.` earlier): `tar -czf out.tgz . && rm -rf build # done`, `git add . && git commit -m "wip (temp)" && rm -rf build`, PS `Set-Location ${HOME}; Remove-Item -Recurse -Force .\obj`.
- hooks/guard.js:329 In PowerShell, `&` after a pipe is the call operator, not a separator, but it clears the carry. `Get-Item C:\ | & Remove-Item -Recurse -Force` is allowed. This form is rare.
- Pipe carry ends at the `;` inside a loop body: `find / -print | while read f; do rm -rf "$f"; done` is allowed. A4 defines it this way, so it is a known limit, not a defect.

## Knowledge candidates
- Pipeline carry: a recursive force rm or Remove-Item in a later `|` stage takes a root, home or wildcard target from an earlier stage (in unclean text: from anywhere earlier) (seen: design #72, guard.js:278-279, :327-329)
- Find run: the delete-scan run opened by `find`; it denies on `-delete` plus a target and hands its target to an rm inside it (seen: design #72, guard.js markWord find branch)
- Unclean text: text with `{ } ( ) # \x60`, a Bash `\`, `<<`, here-strings or typographic quotes, anywhere and even inside quotes. In unclean text no separator is honoured and runs never close (seen: guard.js isCleanText)
- Target set: `/`, `/*`, `~`, `~/`, `$home`, `*`, `.`, `..`, `$env:userprofile`, `$env:homedrive`, `/c`, `/c/`, plus drive roots through isDriveRoot (seen: guard.js TARGETS, isDriveRoot)

## Out of scope
- A dd command wrapped with a backslash continuation is allowed, on BASE as well: `dd if=/dev/zero bs=1M \` + newline + `of=/dev/sda`, and `sudo dd if=img.iso \` + newline + `  of=/dev/sdb bs=4M`. Neither the old regex nor the new pass carries `dd` across `\`-newline. This is likely in practice for long dd commands. hooks/guard.js:126-142 (behavior predates this change)
- `Remove-Item -Recurse -Force ${HOME}\` and `$HOME\` (PowerShell home with a trailing backslash) are not targets (same class as the plan's `$HOME/` finding).
- `Remove-Item -Recurse -Force C:\*.*` is not a drive-root target.
- isCleanText marks text unclean for `(`/`#` even inside quotes, which drives most of the unclean-text over-blocking (pre-existing, guard.js isCleanText).
