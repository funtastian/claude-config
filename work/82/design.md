# Design #82

## Constraints
- All delete decisions come from the word scan `deleteDeny(text, ps)` (hooks/guard.js:670-814). No regex over the whole text. Small regexes only on bounded strings (comment at :414-418). New checks run in constant work per word, or in a constant number of linear passes over one word.
- Targets are judged by `isTarget(w, noSlash)` (:455-465), which has many callers: rm / rd / ri runs (`markWord` :535, :539, :553), find runs and stages (`markFindWord` :513, :520), grep and Get-ChildItem stages (`markStageWord` :640, :642, :650). A new target spelling counts in all of them. That is accepted by plan Assumptions (fail closed).
- `isTarget` caps words at 24 characters (:459, :461), so a huge word costs O(1) today. Any new pass must stay linear in word length. Existing timing rows cover huge words: guard.test.js:389-391, :704-712.
- `HOME_WORDS` (:428) holds spellings that stay a target with trailing separators. `TARGETS` (:426) holds exact lowercase spellings. `isDriveRoot` (:468-472) accepts `X:`, `X:\`, `X:\\`, `X:\.`, `X:\*` and `X:\*.*` only.
- The `${NAME}` join (:718-725) turns the word inside `${...}` into `$NAME`, adding trailing separators only when a break follows them. `${HOME}/*` already denies today, because the next word `/*` is in `TARGETS`. `${env:USERPROFILE}\*` does not deny, because `\*` is no target.
- `del` and `erase` map to kind `ri` (:440). An `ri` run gets rec / force only from PowerShell dashes (:545-552), so cmd `/s` never completes it. `rd` already opens both `rd` and `ri` runs (:688). Its switch test is `/` plus `split('/')` containing `s` (:538).
- Loop carry exists only for a piped `while`: `stage.loop` (:740), arming at the end of the head (:798), `do` / `done` counting at command position (:742-743), and `loopDepth > 0` handing a target to every rm / ri in the body (:693). It runs only in clean Bash text, outside quotes (:738).
- Command position (`cmdPos`) is cleared by any non-prefix word (:728-736), so a word right after `do` / `then` / `else` is not at command position. Making those keywords keep command position would change stage-kind detection (for example `then find ...`). That could turn current deny rows into allows (AC9), so it is ruled out.
- In the Bash tool any `\` makes the text unclean (:591): no run closes and every earlier target is carried (fails closed). A `pwsh -c '…'` command sent through the Bash tool is read in Bash mode, so `\` path separators in it make the whole text unclean. Word splitting still happens at quotes (:436-437), so `~\*` inside it is still one word.
- Tests: node:test, one spawned guard per row (guard.test.js:7-15). Use the helpers `table`, `scanTimed` (:378), `timedRun` and `KB500` (:221). Run with `node --test hooks/guard.test.js`. Issue rows go in their own block. #84 edits git rules and git rows in parallel, so #82 touches no git code (`gitScan`, `gitAsk`, `gitRules`) and no git test rows.
- CONTEXT.md is absent (explore.md).

## Assumptions
- **Lone `?` is not a target.** A word that is only `?` (no base) stays a non-target, in both tools. In PowerShell `?` is the Where-Object alias, and it often sits in a pipeline that ends in `Remove-Item -Recurse -Force`, for example `gci .\logs | ? { ... } | Remove-Item ...`. The script block makes that text unclean, so command position cannot tell the alias from a path. In Bash, `?` matches only one-character names. Every other wildcard-only word follows the plan (`*`, `.*`, `*.*`, `**`, `?*`, `??`, `[a-z]*`), and `~/?` with a base is a target.
- **Bracket class:** a `[`, then at least one character, then the next `]`. So `[]a]` is one class, and `[]`, an unclosed `[` and a lone `]` are literals. This is the same left-to-right, linear closing-bracket search as `isFilterPattern` (:483-497).
- **Children-glob bases** are exactly the plan's list: root `/` (empty base, only when the word starts with `/`), `.`, the `HOME_WORDS` spellings, `$env:SystemDrive` and a drive root `X:`. `..`, `/c` (Git Bash) and a PowerShell `\` (current-drive root) are not bases (plan Findings / Out of scope).
- **The children-glob check has no 24-character cap.** It is a fixed number of linear passes over the word. So `~/` followed by a huge run of `*` still denies (fails closed) instead of slipping past a length cap. A base longer than 24 characters is never a base, so big strings are never lowercased.
- **`${NAME}` join:** after `}`, one or more separators followed only by wildcard characters (`*`, `?`, `.`, `[`, `]`) up to a break join into the word. `${env:USERPROFILE}\*` becomes `$env:USERPROFILE\*`. With no separator, or a literal character in the tail, the join behaves as today (`${HOME}/build` stays `HOME`).
- **cmd `del` / `erase` run (`cdel`):** it completes on `/s` plus a drive root or a drive-root children glob. `/q` is not needed. `del /s *`, `del /s .` and home spellings keep today's allow (plan Finding). It closes at a separator only when bare, like rm / ri. A `del` that is not the command word (`cmd /c del ...`) is not bare, so its run stays open across `;` (fails closed, the same as `cmd /c rd` today).
- **For-loop head position:** `for` counts as a loop head at command position, or as the first word after a `do`, `then` or `else` that was itself at command position. Other positions (after `!` or `time`) are not detected. Unclean text (`{ for ...; }`, `$(...)`) is already covered by the whole-text carry.

## Knowledge candidates
**Children glob**: a delete target made of a **base** (root, `.`, a **home word**, `$env:SystemDrive` or a drive root), then one or more `/` or `\`, then a **wildcard-only** last part. It reaches every child of the base, so a recursive delete of it is denied like the base itself (seen: hooks/guard.js `isTarget`, #82).
_Avoid_: subfolder glob (that is a glob under a named subfolder, which stays allowed)

**Wildcard-only part**: a path part with no literal character: only `*`, `?`, `.` and bracket classes, with at least one `*`, `?` or class. It is the opposite of a **filter pattern** (seen: #82 plan Assumptions).

**Loop carry**: a Bash loop whose head names a delete target (a piped `while`, or a `for` list) hands that target to every rm / Remove-Item in its body, up to the matching `done` (seen: hooks/guard.js `loopDepth`, #75, #82).

**cdel run**: the run that cmd `del` / `erase` opens next to its Remove-Item run. `/s` plus a drive root completes it (seen: #82).

## Tasks
1. Add a new top-level `// ==== #82: children globs, $env:SystemDrive, for-loops, cmd del /s ====` section after the #75 block (end of file), wrapped in `{ }` so its local consts cannot clash with #84. Inside, add the AC1 regression deny rows exactly as the plan lists them:
   - Bash: `rm -rf ~/*`, `rm -rf $HOME/*`, `rm -rf ./*`, `for f in /*; do rm -rf "$f"; done`, `cmd /c del /s /q C:\*.*`.
   - PowerShell: `Remove-Item -Recurse -Force ~/*`, `Remove-Item -Recurse -Force $env:SystemDrive\`, `cmd /c del /s /q C:\*.*`.

   Write backslashes as `\\` in JS strings. These rows are red until tasks 3, 5, 6 and 8 are done. | files: hooks/guard.test.js | covers: AC1
2. Add `isWildcardOnly(part)` in guard.js next to `isFilterPattern`. It is one linear left-to-right pass with the closing-bracket search from Assumptions, and returns true only for a non-empty part made of `*`, `?`, `.` and classes with at least one `*`, `?` or class. In `isTarget`, a word with no `/` or `\` that is wildcard-only is a target, except the lone word `?`. In the #82 block, add these rows:
   - Bash deny: `rm -rf .*`, `rm -rf *.*`.
   - Bash allow: `rm -rf *.log`.
   - PowerShell allow: `Get-ChildItem .\logs | ? Name -like x | Remove-Item -Recurse -Force` and `Get-ChildItem .\logs | ? { $_.Length -gt 0 } | Remove-Item -Recurse -Force`.

   Update the `TARGETS` comment to say that wildcard-only words are targets too. | files: hooks/guard.js, hooks/guard.test.js | covers: AC3, AC8
3. In `isTarget`, add the children-glob check before the 24-character caps:
   - Take the last `/` or `\` in the word. The part after it must be wildcard-only.
   - The base is the text before it, with all trailing separators stripped (so `~//*` and `$HOME\\*` count).
   - The word is a target when the base is empty and the word starts with `/` (not when `noSlash`), when the base is `.`, when the base is at most 24 characters and is in `HOME_WORDS` (lowercased), or when `isDriveRoot(base)` holds.

   Keep the whole check a constant number of linear passes. In the #82 block, add these rows:
   - Bash deny: `rm -rf ~/.*`, `rm -rf $HOME/.*`, `rm -rf ~//*`, `rm -rf ~/**`, `rm -rf ~/?*`, `rm -rf ./.*`, `rm -rf ./*.*`, `rm -rf /.*`, and `pwsh -c 'Remove-Item -Recurse -Force ~\*'`.
   - PowerShell deny, each as `Remove-Item -Recurse -Force <target>`: `~\*`, `$HOME\*.*`, `$env:USERPROFILE\*`, `$env:HOME\*`, `$env:HOMEDRIVE\*`, `.\*`, `C:\.*`.
   - Bash allow: `rm -rf build/*`, `rm -rf ~/tmp/*`, `rm -rf $HOME/tmp/*`, `rm -rf ./build/*`, `rm -rf ~/*.log`, `pwsh -c 'Remove-Item -Recurse -Force ~\tmp\*'`.
   - PowerShell allow: `Remove-Item -Recurse -Force ~\tmp\*`, `Remove-Item -Recurse -Force .\dist\*`.

   | files: hooks/guard.js, hooks/guard.test.js | covers: AC1, AC2, AC3, AC8
4. Extend the `${NAME}` join in `deleteDeny` (guard.js:718-725). After the separators that follow `}`, also skip wildcard characters (`*`, `?`, `.`, `[`, `]`). Join only when at least one separator was skipped and a break or the end of the text follows. Otherwise keep today's behavior. Each lookahead covers only the word right after one `}`, so the scan stays linear. In the #82 block, add these rows:
   - PowerShell deny: `Remove-Item -Recurse -Force ${env:USERPROFILE}\*`.
   - Bash deny: `rm -rf ${HOME}/*`.
   - Bash allow (already present, do not duplicate): `rm -rf ${HOME}/build`.

   | files: hooks/guard.js, hooks/guard.test.js | covers: AC2
5. Add `$env:systemdrive` to `TARGETS` and to `HOME_WORDS`. Reword the `HOME_WORDS` comment to "spellings that stay a target with trailing separators", and keep the set's name. In the #82 block, add these rows:
   - PowerShell deny, each as `Remove-Item -Recurse -Force <target>`: `$env:SystemDrive`, `$env:SYSTEMDRIVE\`, `${env:SystemDrive}\`, `$env:SystemDrive/`, `$env:SystemDrive\*`.
   - Bash deny: `pwsh -c 'Remove-Item -Recurse -Force $env:SystemDrive\'`.
   - PowerShell allow: `Remove-Item -Recurse -Force $env:SystemDrive\temp\build`.

   | files: hooks/guard.js, hooks/guard.test.js | covers: AC1, AC7, AC8
6. Add the Bash for-loop carry in `deleteDeny`. It runs in the same clean, outside-quotes, non-PowerShell block as `while` (:738-744).
   - A `for` word at command position marks `stage.forList = true`. Its list words already reach `markStageWord`, which sets `stage.hard` or `stage.dot` for a target.
   - At the separator that ends the head (the non-pipe branch at :789-799, next to the while arming at :798): when `stage.forList && stageReaches(stage) && loopDepth === 0`, set `loopArmed = true`.
   - The existing `do` / `done` counting then opens and closes the body.
   - Update the `loopDepth` / `loopArmed` comments and the scan comment (:418) to name for-loops.

   In the #82 block, add these rows:
   - Bash deny (AC4 list): `for f in ~/*; do rm -rf "$f"; done`, `for f in $HOME/.*; do rm -rf "$f"; done`, `for f in a /*; do rm -rf "$f"; done`, `for f in *; do rm -rf "$f"; done`, `for f in /*; do if [ -d "$f" ]; then rm -rf "$f"; fi; done`, and the multi-line form built with `NL`.
   - Bash allow (AC5 list): `for f in build/*; do rm -rf "$f"; done`, `for f in *.log; do rm -rf "$f"; done`, `for f in /*; do echo "$f"; done`, `for f in /*; do echo "$f"; done; rm -rf build`.

   | files: hooks/guard.js, hooks/guard.test.js | covers: AC1, AC4, AC5
7. Detect a `for` head right after a keyword. Add a scan flag `afterKw`. It is set when a `do`, `then` or `else` word is read at command position (same clean / unquoted / Bash conditions), and cleared at the next word. A `for` word read while `afterKw` is set also marks `stage.forList`. In the #82 block, add these rows:
   - Bash deny: `if true; then for f in /*; do rm -rf "$f"; done; fi`, `for a in x; do for f in ~/*; do rm -rf "$f"; done; done`, `if false; then :; else for f in *; do rm -rf "$f"; done; fi`.
   - Bash allow: `for a in x; do for f in build/*; do rm -rf "$f"; done; done`.

   | files: hooks/guard.js, hooks/guard.test.js | covers: AC4, AC5
8. Add the cmd `del` / `erase` recursive run:
   - In `DELETE_NAMES`, map `del` and `erase` to a new name kind `del`. In `onWord`, a `del` kind opens both the `ri` and a new `cdel` run, the same way `rd` opens `rd` and `ri` (:688).
   - Add `cdel: null` to `runs`, add `cdel` to the `markWord` loop list (:698), and add a `DELETE_KINDS.cdel` reason ('Recursive delete of a drive root').
   - Give `markWord` a `cdel` branch. A `/` switch word containing `s` (same test as :538) sets rec. A word for which `isDriveRoot(w)` holds, or that is a children glob whose base is a drive root, sets target. It completes on rec and target. It gets no pipeline or loop carry.
   - Close a bare `cdel` run at every separator, like rm / ri (:803-804).
   - Update the header comment (:9) and the scan comment (:417-418) to name cmd `del /s`.

   In the #82 block, add these rows:
   - Deny in both tools (loop over `['Bash', 'PowerShell']`): `cmd /c del /s C:\*`, `cmd /c del /s /q D:\*.*`, `cmd /c del /q /s C:\`, `cmd /c "erase /s /q C:\*.*"`, `Start-Process cmd -ArgumentList "/c del /s /q C:\*.*"`.
   - PowerShell allow: `cmd /c del /s /q C:\temp\*.*`, `cmd /c del /q C:\*.*` (no `/s` keeps today's allow).

   | files: hooks/guard.js, hooks/guard.test.js | covers: AC1, AC6, AC8
9. Add the AC10 timing rows to the #82 block with `scanTimed`. Each pair is a 500 KB repeat of a harmless form, then the same repeat ending in the denied form:
   - Children glob: `rm -rf ~/tmp/* `, ending in `rm -rf ~/*`. Also these hostile single words: `rm -rf ~/` + `*` repeated to 500 KB (deny), `rm -rf ~/` + `[` repeated to 500 KB (allow), and `rm -rf ${HOME}/` + `*` repeated to 500 KB (deny).
   - `$env:SystemDrive` (PowerShell): `Remove-Item -Recurse -Force $env:SystemDrive\temp; `, ending in `Remove-Item -Recurse -Force $env:SystemDrive\`.
   - For-loop: `for f in build/*; do rm -rf "$f"; done; `, ending in `for f in /*; do rm -rf "$f"; done`. Also `for f in ` + `/x ` repeated to 500 KB + `; do rm -rf "$f"; done` (allow).
   - cmd `del /s` (PowerShell): `cmd /c del /s /q C:\temp\*.*; `, ending in `cmd /c del /s /q C:\*.*`.

   | files: hooks/guard.test.js | covers: AC10
10. Run the full suite (`node --test hooks/guard.test.js`). Check that every row that existed before this change keeps its decision. Do not edit or move any existing row. If one changes, record the row and the reason in implement.md, so it can be listed in the issue, and fix the scan when the change is a deny turning into an allow. | files: hooks/guard.test.js (read only), hooks/guard.js | covers: AC9

## Coverage
Coverage: 10/10; unserved tasks: none

## Out of scope
- PowerShell `\` and `\*` (the root of the current drive) are not delete targets: `Remove-Item -Recurse -Force \` is allowed (hooks/guard.js:426, :458).
- A `while` loop head after `do` / `then` / `else` is not detected. Only a piped `while` at command position arms its body (hooks/guard.js:740).
- The cmd `/s` switch test splits any `/`-word, so a Unix path segment `/s/` reads as the switch (hooks/guard.js:538). This fails closed.
- The plan Findings stay open: `../*`, `/c/*`, cmd `%USERPROFILE%` / `%HOMEDRIVE%` / `%SystemDrive%`, `*/` and `~/*/`, and cmd `del /s *` and `del /s .` in the current folder.
