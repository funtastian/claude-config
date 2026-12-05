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
