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
node --test hooks/ → 440 passed, 0 failed

## Deviations
none (task 1 has the harmless 500 KB row twice, labelled AC1 and AC2, as the plan lists both)

## Knowledge candidates
- Delete run: scan state after a delete word (rm, rd/rmdir, Remove-Item), closed at a trusted separator in clean text (seen: hooks/guard.js)
- Crossed rd run: cmd `rd /s` run that passed `&` or `|`; it only denies a drive root (seen: hooks/guard.js)
- Redirect all streams: PowerShell `*>` / `*>>` / `*>&1`; the `*` is not a path (seen: issue #70)

## Out of scope
- hooks/guard.js `dd` deny regex has the same quadratic `.*` shape; git push rules also run `.*` uncharged.
- PowerShell newline does not close a run, so `Remove-Item -Recurse -Force x` NL `Get-ChildItem C:\` stays denied.
- `ri`, `del`, `erase` aliases are not caught.
