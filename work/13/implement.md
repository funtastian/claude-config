# Implement #13
## Summary
Removed what the roles replace in the repo: ExitPlanMode hook from cloud/settings.json, the BACKLOG.md line from the session-start hook, superpowers/mattpocock-skills mentions from global/CLAUDE.md, trimmed Worktrees (6 lines) and added the role-agents-own-model note to Model. README overview updated.
## Behaviors
- No ExitPlanMode hook, valid JSON (AC1 repo half) -> checked by JSON parse
- Hook prints no "Backlog:" line (AC2) -> removed code; existing hook tests still pass
- Global rules: no superpowers/mattpocock-skills//goal, Worktrees trimmed, Model note (AC3-6) -> grep
## Verification
node --test hooks roles -> 301 passed, 0 failed, 1 skipped (pre-existing)
## Deviations
none (no new test written for the removed line: removal only; no test referenced it)
## Out of scope
- PC settings edit, memory deletion, backups (AC1 PC half, AC7): SM after merge. AC9/AC10: user.
