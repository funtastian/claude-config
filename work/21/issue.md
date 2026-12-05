# #21 guard.js header references a guard.ps1 that does not exist

The header comment of `hooks/guard.js` (line 2) mentions `guard.ps1`, but no such file exists in the repo. Either remove the reference or say where it lives.

Found while working on #18.
