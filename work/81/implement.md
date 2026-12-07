# Implement #81
## Summary
In the delete scan, `stage.del` is now set only when the stage's command word (the word that ends command position, or the command after `xargs` and its options) is a delete command. Stages that only mention `rm`/`del`/`ri` as an argument are transform stages, so the two forms from the issue are denied. The git scan is untouched.

## Behaviors
- Both issue forms and the AC2 variants deny → `table('deny', ...)` rows in the #81 block and the AC9 rows (red → green)
- Delete command behind `xargs` / `sudo` / `xargs sudo`, with `-0 -r -n 1 --max-args=1`, stays a delete stage (allow rows) → #81 block (red → green)
- `xargs -I {}`, `-I{}`, `-I '{}'` do not eat the command word (deny rows) → #81 block (red → green)
- Known limits as labelled rows (AC4, AC5 over-deny; AC6 gap, today allow); AC7 real wipes deny → characterization rows, green on arrival
- Linear on 500 KB → 8 `scanTimed` rows (#81)

## Verification
`node --test roles/ hooks/` → 1401 passed, 0 failed (a lint/build step does not exist)

## Deviations
- The AC9 "xargs rm stages repeated" timing rows use `xargs rm -f` instead of `xargs rm -rf`: an `xargs rm -rf` run is not bare and never closes at `;`, so repeating it carries targets into the next `find .` (existing over-deny, same class as AC4).

## Knowledge candidates
- Command word: the word that ends command position in a stage; only a delete command word makes the stage the delete stage (seen: hooks/guard.js deleteDeny)

## Out of scope
- AC4/AC5/AC6 are not covered by the command-word model; they stay known-limit rows.
- An `xargs rm -rf` run never closes at `;` (not bare), so repeated `a | xargs rm -rf; b . | ...` over-denies. Same cause as AC4. hooks/guard.js deleteDeny.
- A middle `find` stage still counts as a delete stage; `sudo -u root rm` and `/usr/bin/xargs` fail closed (see design).

## Review round 2
- Important (missing known-limit row and comment above timing rows) -> fixed: added the over-deny row labelled known limit and a comment explaining why the rows use the -f form.
- Minor 1 (xargsValueWord, value token that splits into two words) -> fixed: the function now returns the end of the value token and every word up to it is skipped; two new deny rows. -I {} and friends unchanged.
- Minor 2 (PowerShell timing row form) -> left as is, per SM.
- Verification: node --test hooks/ -> 1306 tests, 1305 pass, 0 fail, 1 skipped
