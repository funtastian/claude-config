# #72 Guard delete rules: find -delete, xargs, ${HOME}, pipeline Remove-Item, ri/del aliases, slow dd regex

Found while working on #70 (review rounds 2–3). These are remaining gaps in the guard's delete rules (`hooks/guard.js`). All of them were already there before #70.

**Missed deletes** (each one gets through today):
- `xargs` / `find -exec` with the target before the delete word.
- `find / -delete`.
- PowerShell parameters typed with an en dash instead of a hyphen.
- `${HOME}` as a target.
- Pipeline input to Remove-Item (`Get-Item C:\ | Remove-Item -Recurse -Force`).
- cmd targets written as `C:\\`, `C:\.` or `C:\*`.
- PowerShell `ri`, `del` and `erase` aliases.

**Slow rule:** the `dd` regex (guard.js:125) is quadratic on long input.

**Over-strict, fails closed (accepted for now):**
- A quoted `git -c` value ends the prefix, so `git -c user.name="A B" rm -r . && git push -f` is denied instead of asked.
- design.md's "Accepted S5 deviations" doesn't name the assignment and option prefixes (`A=1 rm`, `sudo -u bob rm`, `nice -n 5 rm`).

Done when: each missed delete has a deny test row, and `dd` answers in under 2 s on 500 KB input.

