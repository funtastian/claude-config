issue: #17   lane: XS   branch: 17-haiku-full-id   base: 2483fc24349c6eaac5117c37fd553746a939fa9f
worktree: /c/Users/Kontrabastian/Documents/projects/claude-config/.claude/worktrees/17-haiku-full-id
log:
- 2026-12-05 repro: claude -p --model haiku -> modelUsage claude-sonnet-5-5; --model claude-haiku-5-5 -> claude-haiku-5-5; --model sonnet -> sonnet
- 2026-12-05 lane XS: full model id in prompt-check.js and doctor.sh, README caveat; node --check + bash -n ok
