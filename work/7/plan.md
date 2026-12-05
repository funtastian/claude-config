# Plan #7: Architect role with haiku explorer (lane L)

Written by the SM (bridge). Approved by the user in chat on 2026-12-05 ("finish up the entire backlog … merging is approved"); open questions answered with the epic #1 design.

## Goal
Lane L gets a design step: a cheap explorer maps the code, then the Architect writes `work/<n>/design.md` with 2–3 options, a decision and a task list in which every acceptance criterion has a task. The M/L bridge in the SM skill goes away.

## Decisions
1. **Two agents, both dispatched by the SM** (no nested spawning, so it works the same everywhere):
   - `roles/explorer/agent.md`: haiku, effort low, tools Read, Grep, Glob, Write. Writes only `work/<n>/explore.md` (≤ 60 lines): entry points, the files and functions the plan touches, existing patterns and test setup, with file:line. Source: Anthropic feature-dev code-explorer.
   - `roles/architect/agent.md`: opus, effort high, tools Read, Grep, Glob, Write. Writes only `work/<n>/design.md`. Reads plan.md, explore.md and CONTEXT.md if present; reads code only to check what explore.md says.
2. **design.md:** constraints found; 2–3 options with trade-offs (Anthropic code-architect + Matt Pocock "design it twice"); the decision and why (deep modules, seams: Matt Pocock codebase-design); terms for CONTEXT.md if the domain needs them (domain-modeling glossary format, as candidates only); ordered tasks, each with files and the criteria it covers; a coverage line (Spec Kit analyze): every criterion has ≥ 1 task, every task serves a criterion.
3. **Modes** (SM passes MODE): `full` (lane L story) or `tasks` (bug or small L: skip options, constraints + tasks only).
4. **Handback to BA:** when a constraint makes a criterion impossible or contradictory, the Architect writes no design.md and returns `STATUS: handback` with the conflict. The SM re-dispatches the BA with `ANSWERS: conflict from Architect: …`, then repeats the BA checkpoint with the user. One handback per item; a second one → `needs-you`.
5. **Return block:** `STATUS: done | handback`, `FILE`, `OPTIONS: <n>`, `TASKS: <n>`, `COVERAGE: <criteria with tasks>/<criteria>`, `CONFLICT: <one line or none>`.
6. **SM skill:** lane L = BA → checkpoint → Explorer → Architect → Dev → Tester → Reviewer. Remove the bridge text. A design is not a user checkpoint (the epic's checkpoints are after BA, at merge, before release).
7. **Sources:** `C:/Users/KONTRA~1/AppData/Local/Temp/claude/s/871095604389/scratchpad/src/` — anthropic/code-explorer.md, anthropic/code-architect.md, mp/engineering_codebase-design_*.md, mp/engineering_domain-modeling_*.md, speckit/analyze.md. All licenses already in `roles/licenses/`; add THIRD_PARTY rows. Ref files under `roles/architect/ref/`, each well under 1,500 words.

## Acceptance criteria
- **AC1** Given plugin.json, then it lists `./explorer/agent.md` and `./architect/agent.md`, and `node --test roles/` passes.
- **AC2** Given the two agent files, then explorer has `model: haiku` and tools Read, Grep, Glob, Write; architect has `model: opus`, `effort: high`, tools Read, Grep, Glob, Write; both under 12,000 characters (structure test asserts the models).
- **AC3** Given the architect file, then design.md's template has options, decision, tasks with files and criteria, and the coverage line, and the return block matches decision 5.
- **AC4** Given the SM skill, when lane L is picked, then the order is BA → checkpoint → Explorer → Architect → Dev → Tester → Reviewer, a handback re-dispatches the BA once, and no "bridge" text remains.
- **AC5** (behavioral, checked by the SM after merge) Given a lane L item, then design.md has 2–3 options, a decision and a task list covering every criterion; and a deliberately conflicting plan returns `STATUS: handback`.

## Out of scope
Knowledge candidates flow (#10). Plugin version bump (SM does it at ship).
