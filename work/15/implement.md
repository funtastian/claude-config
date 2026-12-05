# Implement #15
## Summary
Added `hooks/statusline.js` (the PC status line script, copied verbatim so PC and cloud share one source), wired it into `cloud/settings.json` as a `statusLine` command, and made `cloud/setup.sh` fetch it to `~/.claude/statusline.js` with the existing fail-soft `fetch`. README lists it.
## Behaviors
- AC2 dirty repo output -> "dirty repo prints model, ctx, folder and branch with star" (red -> green)
- AC3 clean repo -> "clean repo prints branch without star"
- AC4 no model/ctx, non-git -> "no model, no context, non-git folder prints only the folder"
- rounding 42.5 -> 43 -> "context percentage rounds half up"
- AC5 -> "empty input ..." and "invalid JSON ..." (exit 0, empty stderr)
- AC6 -> "output matches the PC status line script ..." (skipped if ~/.claude/statusline.js is absent; identical by construction since the file is a copy)
- AC1 -> "cloud settings wire a command status line to an installed script" (checks settings.json and the setup.sh fetch line)
- AC7 -> "setup survives a failed download ..." (fake curl failing for statusline.js; exit 0, message on stderr, other files installed; skipped without bash)
Seam: the script run as a process (stdin JSON -> stdout), settings.json, and setup.sh run with a fake curl.
## Verification
`node --test hooks/` -> 13 passed, 0 failed, 0 skipped; `bash -n cloud/setup.sh` -> ok; settings.json parses.
AC8/AC9 are the user's manual phone check (not done here).
## Deviations
none. The PC was not switched over; it still runs its own ~/.claude/statusline.js.
## Out of scope
- The PC copy at ~/.claude/statusline.js can now drift from hooks/statusline.js; switching the PC settings to the repo script is a separate user step.
