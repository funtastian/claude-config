# Implement #70
## Summary
The three delete regexes (rm, Remove-Item, cmd rd/rmdir) are gone from the guard's `deny` list. The word scan (`deleteDeny`) is now the only recursive-delete check, so it is linear and honours separators. It also skips PowerShell `*>`, and the `rd`/`rmdir` alias now opens the Remove-Item run.

## Behaviors
- Remove-Item 500 KB harmless line allow in <2 s; AC4 separators allow; AC5 PS deny → `delete scan timing Remove-Item repeated...`, `PowerShell allow/deny` rows (red → green)
- rm separators allow (AC3), AC5 Bash deny, rm 500 KB pair → task 2 rows (red → green)
- `*>`, `*>>`, `*>&1` allow; real `*` deny (AC6/AC7) → task 3 rows (red → green)
- PowerShell rd/rmdir alias deny/allow, pwsh nested, 500 KB pair (AC8/AC9/AC2) → task 4 rows (red → green)
- cmd `rd /s /q` 500 KB pair; crossed run pins (`& dir D:`, `| dir C:\`, `&& rd /s /q .`, allow `&& cd ..`) → task 5 rows (red → green)

## Verification
node --test hooks/ → 467 tests, 466 passed, 0 failed, 1 skipped

## Deviations
none (the duplicate AC2 harmless Remove-Item timing row was dropped in round 2; the AC1 row covers it)

## Review round 2
- F1 Critical (`*>` inside quotes) → fixed: redirect exemption needs clean text and no open quote; 3 deny rows added (red first).
- F2 Critical (stored/aliased delete word) → fixed with the simple rule: a run closes at a separator only if its delete word was bare (clean text, unquoted, not next to `=`, first word of its segment after sudo/env/command/git prefixes); any other delete word keeps the run open. `git` is a prefix so `git rm ... && git push -f` still closes. 5 deny rows + 2 allow rows added.
- F3 Important (switch word > 16 chars) → fixed: dropped the length cap in the rd switch check; 2 deny rows added.
- Minor comment "No regex runs in the loop" → fixed. Minor duplicate AC1/AC2 timing row → fixed (removed). Other minors (row placement, unpinned S5 extras) → not done.

## Review round 3
- Important (ask/allow to deny for git global options, exec-now wrappers, docker/npm rm) → fixed (a): `git` global options (-C, -c incl. `name=value`, --git-dir, --work-tree, --namespace, --no-pager, -P) and wrappers time/nice/nohup/doas/exec keep command position. (b) ask rows pinned (git -C, -c, --no-pager, --git-dir, time, nice, nohup, doas, exec), red first. (c) docker/npm/quoted-rm class recorded in design.md as accepted S5 deviation, pinned `docker rm -f web; cp -r conf .` deny.
- Minor cmdPos comment → fixed. Minor git prefix rows (`git rm -rf x; rm -rf /` deny, `git rm -rf x; ls /` allow) → added. Minor RM const and its timing rows → moved into the task 2 section. Minor unpinned extras → documented in design.md.

## Knowledge candidates
- Delete run: scan state after a delete word (rm, rd/rmdir, Remove-Item), closed at a trusted separator in clean text (seen: hooks/guard.js)
- Crossed rd run: cmd `rd /s` run that passed `&` or `|`; it only denies a drive root (seen: hooks/guard.js)
- Redirect all streams: PowerShell `*>` / `*>>` / `*>&1`; the `*` is not a path (seen: issue #70)

## Out of scope
- hooks/guard.js `dd` deny regex has the same quadratic `.*` shape; git push rules also run `.*` uncharged.
- PowerShell newline does not close a run, so `Remove-Item -Recurse -Force x` NL `Get-ChildItem C:\` stays denied.
- `ri`, `del`, `erase` aliases are not caught.
