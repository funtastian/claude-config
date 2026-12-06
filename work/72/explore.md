# Explore #72
## Entry points
- stdin handler (hooks/guard.js:643-651): dialect is `ps` iff tool_name is PowerShell; maskMentions (:650); decide(text ?? cmd, ps) (:651)
- decide (guard.js:303-311): `deny` regex list (:304), then deleteDeny (:306-307; throw maps to rm reason), then gitAsk (:308)
- deleteDeny(text, ps) (guard.js:228-294): the only delete scan

## Touched code
- DELETE_KINDS (guard.js:134-139): reason texts for rm, rd, rdx, ri. Delete-only.
- TARGETS (guard.js:140): `/ /* ~ ~/ $home * . .. $env:userprofile $env:homedrive /c /c/`. Delete-only.
- isBreakChar (guard.js:142-150): word breaks. En dash U+2013 and em dash U+2014 are not breaks, so `–Recurse` is one word. Used by the word loop in deleteDeny and by git code.
- DELETE_NAMES (guard.js:152): remove-item->ri, rmdir->rd, rd->rd, rm->rm. No ri/del/erase entries. Delete-only.
- deleteKind (guard.js:153-165): delete-word test on the last 20 chars, `.exe` stripped; a word starting with `-` is never a name (:156). Delete-only.
- isTarget (guard.js:167-172): TARGETS, or drive `X:`, `X:\`, `X:/`; `noSlash` drops `/`-led targets for cmd rd. Delete-only.
- markWord (guard.js:175-200): rdx: drive root only (:176). rm: `--recursive`/`--force` prefixes and `-` letters r/f (:177-185). rd: `/s` switch (:186-189). ri (also PowerShell rd/rmdir): `-name` prefix match on recurse/force, name <=7 chars (:190-197). Complete when rec && target && (rd || force) (:199). Delete-only.
- isCleanText (guard.js:205-221): unclean on backtick, ( ) { } #, `\` (bash only), `<<`, `$'`/`@'`/`@"`, `--%`, `$[`, U+2018-201E, or unterminated quote. Unclean text never closes a run (:202-204).
- PREFIX_WORDS (guard.js:224), GIT_OPT_VALUE and GIT_OPT_FLAG (guard.js:226-227): used by deleteDeny (:267-269) for prefix words and git options. These are shared with git prefix handling (#65 area).
- deleteDeny body (guard.js:228-294):
  - onWord (:230-244): a delete word opens runs; `rd` opens rd and ri (:236). `bare` = unquoted command word at command position; a non-bare open keeps a run open at separators (:237-238). Other words go to markWord for each open run; a completed run returns its kind (:242).
  - Loop (:253-292): words end at break chars. cmdPos (:252, :263-271): prefix words keep command position. `*>` redirect skip (:259).
  - Separators (:279-291): `;`, `|` (not after `>`), `\n` (bash only), `&` (not in `<&` or `>&`). Each resets cmdPos and gitOpts and closes bare rm and ri runs (:283-284). Newline closes bare rd and rdx (:285). `&` or `|` (not `;`) keeps a crossed rd run as rdx (:286-289).
  - `|` is a separator (:279): it closes bare rm and ri runs (:283-284), so no pipeline stage carries a run across `|` today.
- dd rule (guard.js:125): in the `deny` array; regex `\bmkfs(\.\w+)?\b|\bdd\s+.*of=/dev/`, case-insensitive via R() (:11). Same line as mkfs. The `.*` after each `dd\s+` scans to end of line, so repeated `dd ` with no `of=/dev/` is quadratic (not timed here).
- Other `deny` regexes (guard.js:124, :126): format/Format-Volume/diskpart and fork bomb. Not delete rules.
- gitRules, gitAsk, gitWordEnd (guard.js:23-121): git only.
- Header comment (guard.js:9): names rm, rd/rmdir and Remove-Item as the delete scan's words.

## Patterns and conventions
- Word scan, no regex for deletes; fails closed on unclean text (guard.js:130-133, :202-204).
- Bounded reads per word: 20 chars (:157), 16 (:168), 11 for rm long option (:179), 7 for ri names (:193).
- Mention masking before decide (guard.js:314-317, :650).

## Tests
- Runner and command: node:test. Invoked as `node --test hooks/guard.test.js` (not verified against a package.json).
- Layout: one file, hooks/guard.test.js; each case spawns guard.js (guard.test.js:6-8); GUARD_SCRIPT overrides the path (:6).
- Closest example: rm / rd / Remove-Item tables (guard.test.js:398-434); 500 KB timing helper scanTimed (guard.test.js:377-383) with rows at :384-431.
- dd: guard.test.js:29 and :333 list `dd if=/dev/zero of=/dev/sda` (table type at :333 not read). No 500 KB dd timing row exists.

## Essential files
- hooks/guard.js (lines 123-311, 643-651)
- hooks/guard.test.js (lines 1-15, 376-434)
- work/72/plan.md (AC1-AC10, A1-A10)
- hooks/guard.js lines 23-121 (gitAsk, for the #65 boundary)
- CONTEXT.md: not found in hooks/; the repo root was not checked

## Out of scope
- guard.js:125 `dd` quadratic `.*` is the in-scope S8 item, listed here for location only.
- none otherwise
