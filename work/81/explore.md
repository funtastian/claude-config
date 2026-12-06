# Explore #81
## Entry points
- hooks/guard.js `decide(text, ps)` (guard.js:932): calls `deleteDeny(text, ps)`; a crash fails closed to the rm kind.
- hooks/guard.js `deleteDeny(text, ps)` (guard.js:756): the delete scan, one left-to-right word stream; `ps` marks PowerShell.
- hooks/guard.js `respond` (guard.js:925): writes the hook JSON decision.
- CONTEXT.md: not present at the worktree root (read failed).

## Touched code
- hooks/guard.js `DELETE_NAMES` / `deleteKind(w)` (guard.js:488-501): maps a word to a delete kind (rm, rd, ri, del, find, ...) at any position.
- hooks/guard.js `onWord(w, bare)` (guard.js:769-788): a delete word sets `stage.del = true` (guard.js:776) with no command-position check; `bare` only decides run closing. This is the #81 hole: `dirname rm` and `-OutVariable del` set `stage.del`.
- hooks/guard.js pipe handling (guard.js:885-893): on `|`, `pipeTarget` takes `stageReaches(stage)`; `pendingDot` is handed on only when the next stage has no delete word (guard.js:890: `else if (pendingDot && !stage.del) pipeTarget = true`).
- hooks/guard.js stage state (guard.js:692-745): `newStage()` (guard.js:694) holds kind, dot, hard. `stageKindOf(lw, ps)` (guard.js:695-700) returns find / grep / gci; it is used only for a bare word at command position (guard.js:851-852). `markStageWord` (guard.js:701-737), `stageReaches` (guard.js:738-745).
- hooks/guard.js command-word tracking (guard.js:816-825): `cmdPos` stays true across words in `PREFIX_WORDS` (guard.js:688: sudo, env, command, git, time, nice, nohup, doas, exec). `xargs` is not in the set. Git options are handled at guard.js:821-822.
- hooks/guard.js quoted shell rule (guard.js:832-843): runs only when `clean && quote !== null && !ps`. Quoted for / do / done depth uses `stage.qWin`, `qDepth`, `qHit`. The `!ps` test is where the PowerShell-tool `wsl bash -c 'for ...'` gap comes from.
- hooks/guard.js quote handling (guard.js:866-876): inside quotes the loop `continue`s, so a `;` inside `bash -c '...'` does not close a bare rm run. This is the quoted-run over-deny (`...done; ls /` sees `/` as a target).
- hooks/guard.js carry in `onWord` (guard.js:780-782): a delete word takes `target` from `pipeTarget`, `loopDepth`, `stageReaches(stage)` (unclean text) or `stage.qDepth`.
- hooks/guard.js `markWord` (guard.js:605-641) and `isTarget` (guard.js:529): per-kind target, recursive and force marking.
- hooks/guard.js `isCleanText(text, ps, relaxed)` (guard.js:651-685): backtick, `$(`, unquoted `(){}#`, or an unbalanced quote makes text unclean; unclean text never closes a run.

## Patterns and conventions
- Command-word detection: `stageKindOf` runs when `wasCmd && !cmdPos && bare` (guard.js:851). Reusable for "command word of a stage".
- Prefix words: guard.js:688 `PREFIX_WORDS`, the same set used for command position at guard.js:823.
- Delete-scan doc comment: guard.js:460-464 describes pipeline carry and filtered `.`; it would need updating if the model changes.
- Linear-time rule: bounded work per word, e.g. guard.js:493 (last 16 characters only) and guard.js:504 (one pass in isWildcardOnly).
- Fail-closed: guard.js:935 (crash gives rm deny); guard.js:653-684 (unclean text).
- Known-limit labelling: guard.test.js:854-856 uses `// known limit: see #81` on `table('allow', ...)` rows; guard.test.js:968-969 uses `// known limit:`.

## Tests
- Runner and command: `node --test roles/ hooks/` (work/10/test.md:23 records the run). Layout: `hooks/guard.test.js` uses `node:test` and `assert`; helpers at guard.test.js:6-16 (`send`, `run`, `decisionOf`, `table(expected, commands, toolName)`); `scanTimed(name, command, expected, toolName)` at guard.test.js:378-384 (2 s limit, 500 KB inputs).
- Closest example: guard.test.js:854-856 (the two #81 known-limit rows, AC1 targets) and guard.test.js:385-390 (delete-scan timing rows).
- Quoted-loop rows: guard.test.js:960-973 (bash -c for-loop deny and allow rows, a known-limit row at 968-969, timing at 971-973).

## Essential files
- hooks/guard.js (lines 460-470, 485-501, 605-641, 651-745, 756-923): delete scan and stage model.
- hooks/guard.test.js (lines 6-16, 378-397, 834-859, 960-973): helpers, timing, #81 rows, quoted-loop rows.
- work/81/plan.md: scope and AC1-AC9.
- work/81/issue.md: issue spec.

## Out of scope
- guard.test.js:968-969: a known-limit row for split quoting (`'rm'`) that hides the rm word from the quoted loop rule; labelled, but not tied to #81 (observed only).
