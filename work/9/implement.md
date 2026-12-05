# Implement #9
## Summary
SM skill gets an "Unattended runs" section (detection via `next unattended` or ralph-loop prompt, park definition, run file, end-of-run summary, promise output) and every ask point states its unattended outcome. README documents the start command. Added growth.js to measure input tokens per item from a transcript.
## Behaviors
- growth.js reads input tokens at each /roles:sm start, growth, average, verdict vs 25k → growth.test.js (4 tests, red → green)
- AC3 ask points (BA questions, discovery, checkpoint, architect handback, coverage, Dev blocked/handback, Tester fail, Reviewer round 2) each say park + what to comment → SKILL.md (doc, no test)
- AC4 attended behavior unchanged: asks stay as written; Unattended text is additive
- AC5 summary format in SKILL.md; AC10 README
## Verification
node --test roles → 48 pass, 0 fail
SKILL.md size: 11181 bytes (was 9807)
Not verified: AC1, AC2, AC5-AC9 need a live run on a throwaway repo (SM, after merge).
## Deviations
none (plugin version not bumped, as instructed)
## Out of scope
- Max-iterations cannot trigger a summary, since the SM cannot know it is the last pass; user reads work/unattended-run.md.

## Review round 2
- [Important] run file in tracked `work/`, never cleared → fixed: now `$(git rev-parse --git-common-dir)/unattended-run.md` (untracked); rule: a pass finding it older than 24 h deletes it first, the summary pass deletes it afterwards (SKILL.md, README.md).
- [Important] growth.js counted non-starts → fixed: only non-meta, non-compact-summary, non-task-notification user entries starting with `/roles:sm`, `<command-name>/roles:sm` or `Stop hook feedback:` (containing `/roles:sm`); 2 new tests. Verification: `node --test roles` → 51 pass, 0 fail.
- Minor (README answered items, BACKLOG EMPTY pointer) → fixed. BA `MODE: revise` unattended outcome → not changed (unreachable today).

## Review round 3
- [Important] growth.js missed real typed commands → fixed: matches `<command-name>/roles:sm</command-name>` anywhere, and `<command-name>/ralph-loop:ralph-loop</command-name>` whose args contain `/roles:sm`, plus the existing rules. Fixtures now use the real format (reproduced from the reviewer's description; no personal content); new test covers ralph-loop with and without `/roles:sm`.
- [Important] promise hidden by delete after it → fixed: SKILL.md reads and deletes the run file first, then prints summary + promise as the last text, no tool call after.
- Minor "older than 24 h" → fixed ("last modified more than 24 h ago"). BA `MODE: revise` unattended outcome → unchanged (unreachable today).
- Verification: `node --test roles` → 52 pass, 0 fail
