# #20 Guard lets subshell, quoted and long-flag recursive root deletes through

`hooks/guard.js` lets these recursive deletes of the root through, before and after the #18 fix:

- `(rm -rf /)` (subshell: `dangerTarget` doesn't accept `)` after the target)
- `rm --no-preserve-root -rf /` (the flag regex expects the `-rf` group right after `rm`)
- `"rm" -rf /` and `'rm' -rf /` (quoted command word)
- `Start-Process cmd -ArgumentList "/c rd /s /q C:\"` (PowerShell launching cmd)

Expected: all of them are denied, with a test each in `hooks/guard.test.js`.

Found while working on #18.

