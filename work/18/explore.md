# Explore #18
## Entry points
- stdin handler (hooks/guard.js:36-43): reads JSON from stdin, takes `tool_input.command`, returns on empty command, runs deny list then ask list; any exception passes through silently
- respond() (hooks/guard.js:29-33): writes `hookSpecificOutput` JSON with `permissionDecision` and `permissionDecisionReason` to stdout
- Hook wiring (cloud/settings.json:21): `node "$HOME/.claude/hooks/guard.js"`

## Touched code
- hooks/guard.js:7 `dangerTarget`: regex for a root/home/wildcard target; matches after `\s`, `=` or start, optional quote, then `/`, `~`, `$HOME`, `*`, `.`, `..`, drive letter, `/c`; ends at space, `;`, `&`, `|` or end. Used by the rm and Remove-Item deny rules
- hooks/guard.js:2 `R()` (line 8): builds a case-insensitive RegExp from a string
- hooks/guard.js:10-17 `deny` array: [regex, reason] pairs for recursive force delete (rm, Remove-Item), drive-root rd/rmdir, format/Format-Volume/Clear-Disk/Initialize-Disk/diskpart, mkfs/dd of=/dev/, fork bomb. Matched with `re.test(cmd)` on the whole command text (unanchored, no quote or segment awareness)
- hooks/guard.js:19-27 `ask` array: git push --force/-f, push to main/master, reset --hard, clean -f, branch -D (case-sensitive, line 25), checkout/restore of `.`. Same whole-text matching
- hooks/guard.js:40-41: deny checked first, then ask; deny wins
- hooks/guard.js: does not read `tool_name`, so Bash and PowerShell calls get the same regexes and no quoting awareness

## Patterns and conventions
- Test runner already in use: `node:test` with `require('node:test')`, no dependencies: hooks/statusline.test.js:1, hooks/session-context.test.js
- Hook output format is the `hookSpecificOutput` shape: hooks/guard.js:30-32
- Regex built with String.raw and the R() helper: hooks/guard.js:7-27
- Hook scripts are plain stdin/stdout Node with a try/catch that passes through: hooks/guard.js:36-43

## Tests
- Runner and command: `node --test` (Node built-in). Layout: `hooks/*.test.js`, next to the script. Closest example: hooks/statusline.test.js:23 (`test('dirty repo ...')`), and hooks/statusline.test.js:40 (`empty input exits 0 with empty stderr`), which covers the stdin contract
- No `hooks/guard.test.js` exists yet (Grep for guard found no test file under hooks/)

## Essential files
- work/18/plan.md (AC1-AC9 and Assumptions)
- hooks/guard.js (whole file, 43 lines)
- hooks/statusline.test.js (test style and stdin-driven examples)
- cloud/settings.json:21 (how the hook is wired)
- work/18/issue.md (original repro table)

## Out of scope
- hooks/guard.js:14: `format`/`diskpart` are anchored to start or `[;&|]`, but `Format-Volume`, `Clear-Disk` and `Initialize-Disk` match at any position (`\b...\b`, no anchor). Observed, not analysed for this issue
- hooks/guard.js:7 `dangerTarget` includes `\.` and `\.\.`, so `rm -rf .` matches the rm deny rule (line 11). Relevant to AC2 as stated
- README.md and roles/sm/skills/sm/SKILL.md mention guard; not read in detail
