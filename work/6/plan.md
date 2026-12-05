# Plan #6: Tester role (lane M, part 2)

Written by the SM (bridge). Approved by the user in chat on 2026-12-05 ("finish up the entire backlog … merging is approved"); open questions answered with the epic #1 design.

## Goal
A Tester role that, after Dev, proves every acceptance criterion in plan.md is covered by a test, adds the missing ones, and writes `work/<n>/test.md`. It completes lane M: BA → checkpoint → Dev → Tester → Reviewer.

## Decisions
1. **Model and tools:** sonnet, effort medium, tools Read, Edit, Write, Bash, Grep, Glob. Reads CLAUDE.md (no `omitClaudeMd`): it needs the project's test conventions.
2. **Writes tests only.** It may add or extend test files and must not change production code. If a new test fails because the code is wrong, it keeps the failing test out of the commit (records it verbatim in test.md) and returns `STATUS: fail`.
3. **Criteria trace:** a table criterion → test (file:name) → covered | partial | missing → action. Gaps are rated 1–10 like pr-test-analyzer (only 7+ must be fixed by adding a test; lower ones are listed).
4. **Test level:** unit by default; integration or e2e only where a criterion crosses a boundary (process, file system, network, UI). Playwright only if the project is a web project that already has it; the Tester never adds new test dependencies (that would be a new issue).
5. **SM flow:** `STATUS: fail` sends the item back to Dev as round 2 with `REVIEW: work/<n>/test.md`; this uses the same 2-round budget as review. `pass` → Reviewer.
6. **Reviewer** also reads test.md (one line in reviewer/agent.md step 1).
7. **Source:** Anthropic pr-review-toolkit pr-test-analyzer (Apache-2.0, already in `roles/licenses/`); attribution row in THIRD_PARTY.md. Source copy: `C:/Users/KONTRA~1/AppData/Local/Temp/claude/s/871095604389/scratchpad/src/anthropic/pr-test-analyzer.md`.

## Acceptance criteria
- **AC1** Given plugin.json, then it lists `./tester/agent.md`, and `node --test roles/` passes (structure test covers it).
- **AC2** Given `roles/tester/agent.md`, then its frontmatter has `name: tester`, `model: sonnet`, tools Read, Edit, Write, Bash, Grep, Glob, and the file is under 12,000 characters.
- **AC3** Given the agent file, then it defines test.md (trace table, gaps with rating, added tests, checks run) and an exact return block `STATUS: pass | fail`, `FILE`, `CRITERIA: <covered>/<total>`, `ADDED: <n tests>`.
- **AC4** Given the SM skill, when lane M runs, then the order is BA → checkpoint → Dev → Tester → Reviewer, and a Tester `fail` re-dispatches Dev round 2 with test.md.
- **AC5** Given a lane M item where one criterion has no test, when the Tester runs, then test.md marks it missing and a new test for it is committed. (Behavioral: the SM checks it on the next lane M item.)

## Out of scope
Architect (#7), Release (#11). Plugin version bump (SM does it at ship).
