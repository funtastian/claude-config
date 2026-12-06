# Plan #67: Lean as a product-quality standard across the roles, with senior framing

## Goal
Today "lean" in the roles harness means few tokens only. The user also means lean product quality: usable UX, sensible performance and memory, reuse instead of duplication, and the simplest change that works. Each role should act as a senior practitioner and apply one shared, short lean standard at its own step, without making prompts longer than needed and without building more than the criteria ask.

## Scope
- One shared lean standard covering simplicity, reuse, performance and memory, and UX, including a guard against gold-plating.
- Every role agent (BA, Explorer, Architect, Dev, Tester, Reviewer, PO, Release) framed as senior and pointing to the shared standard.
- BA: criteria for UX states and performance or memory budgets where the issue touches them.
- Explorer and Architect: find existing code to reuse; Architect checks performance and memory criteria in its decision.
- Dev: smallest working change, reuse before writing new code, no dead code.
- Tester: proves performance, memory and UX criteria where they exist.
- Reviewer: a lean axis next to Spec and Standards.
- Token cost of the change stays small.
- The roles test suite keeps passing.

## Out of scope
- Changing any role's model or effort.
- The worker and scout agents and the SM skill (worker and scout are not lane roles; the SM has no agent file).
- Making any role invoke the `frontend-design` skill or adding a new dispatch for UI work.
- Benchmark or profiling tooling, and performance budgets for this repo itself.
- Removing existing duplication anywhere in the repo.
- Changes to lanes, the token budget table or the SM flow.

## User stories
1. As the user, I want every role to apply one shared lean standard at its own step, so that UX, performance, memory, reuse and simplicity are covered without me asking each time.
2. As the user, I want each role framed as a senior practitioner, so that it judges trade-offs like an experienced engineer.
3. As the user, I want the standard short and stated once, so that each dispatch costs few extra tokens and nothing beyond the criteria gets built.

## Acceptance criteria
- **AC1** Given the roles plugin after the change, when a reader opens the shared lean standard, then it is a single file of fewer than 1,500 words with one section each for simplicity (smallest working change, no dead code, no unrequested hooks or options), reuse (search existing code before writing new, do not duplicate what the repo already has), performance and memory, and UX (loading, empty and error states).
- **AC2** Given the shared lean standard, when a reader reads it, then it states that UX, performance and memory criteria and checks apply only where the issue touches them, and that nothing beyond the acceptance criteria is built.
- **AC3** Given each of the agent files for BA, Explorer, Architect, Dev, Tester, Reviewer, PO and Release, when a reader opens it, then its "You are the ..." line frames the role as senior, and the file references the shared lean standard by path without copying any of its sections.
- **AC4** Given the BA's instructions, when a reader reads them, then they require: for an issue that changes what a user sees, a criterion for each loading, empty or error state that applies; for an issue that touches a path where time, volume or memory matter, a criterion with a number (for example a time or memory limit at a stated input size); and no such criteria when the issue touches neither.
- **AC5** Given the Explorer's and Architect's instructions, when a reader reads them, then the Explorer must list existing code that already does part of what the plan asks (with file:line, or "none found"), and the Architect's decision must name the existing code it reuses (or "none found") and, where plan.md has a performance or memory criterion, how the chosen option meets its number.
- **AC6** Given the Dev's instructions, when a reader reads them, then they require searching for existing code before writing new code and reusing it, the smallest change that passes the criteria, and no dead code (unused functions, unused parameters, commented-out code) left in the diff.
- **AC7** Given the Tester's instructions, when a reader reads them, then a performance or memory criterion must be proved by a test that measures against its stated number, each UX state criterion by its own test, and no performance or UX test is added when no such criterion exists.
- **AC8** Given the Reviewer's instructions and review.md template, when a reader reads them, then the review has a Lean axis next to Spec and Standards that covers duplication of code already in the repo (not only within the change), complexity beyond what the criteria need, performance and memory against stated criteria, and UX states; lean findings use the existing 80+ confidence and severity rules, and the Minor list stays at most 5 entries in total.
- **AC9** Given the branch compared with BASE, when the character counts are compared, then each of the eight role agent files has grown by at most 600 characters and no size limit in the roles structure test is raised.
- **AC10** Given the branch, when `node --test roles/` runs, then it reports 0 failures.

## Assumptions
- "Every role" means the eight lane and harness role agents (BA, Explorer, Architect, Dev, Tester, Reviewer, PO, Release). Worker, scout and the SM skill are not changed.
- PO and Release get only the senior framing and the pointer; the issue asks for a concrete lean step from BA, Architect, Dev, Tester and Reviewer, plus Explorer from the "Wanted" list.
- `frontend-design` is not brought into the roles: role agents cannot invoke skills, so the standard states the UX checks itself.
- The 600-character growth cap per agent file is the measurable form of "short prompts, not long ones"; the user can change the number at the checkpoint.
- The Architect's files are close to their existing combined size limit (9,432 characters). Rewording existing Architect text to fit is allowed, as long as every phrase the structure test checks stays.
- Lean findings get no new severity level; a duplicate of existing repo code counts as a real maintainability problem (Important) only at confidence 80 or higher.

## Knowledge candidates
- Lean (product): the smallest change that meets the acceptance criteria, reusing existing code, with UX, performance and memory criteria only where the issue touches them; distinct from lean tokens (seen: issue #67).

## Answers
- Token efficiency -> primary goal: short prompts, the standard in one shared ref, not repeated in each role.
- Scope -> no scope creep: lean means simplest and smallest, not gold-plating.
- Review output -> minimal review lists for the user.
