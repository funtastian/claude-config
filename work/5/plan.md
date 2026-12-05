# Plan #5: BA role (lane M, part 1)

Written by the SM (bridge: the BA role does not exist yet). Approved by the user in chat on 2026-12-05 ("finish up the entire backlog … merging is approved"); open questions answered with the epic #1 design.

## Goal
A BA role that turns an issue into `work/<n>/plan.md` with pass/fail acceptance criteria, asking the user at most one round of questions through the SM. It is the first step of lanes M and L.

## Decisions (answers to the open questions)
1. **Business side only.** The BA writes goal, scope, criteria and assumptions. No approach, no tasks, no file list: the Dev (lane M) or the Architect (lane L) owns the how. The BA may read code (Grep/Glob/Read) only to learn current behavior and names.
2. **Two dispatches at most.** Dispatch 1 returns `STATUS: questions` (max 5, each with a recommended answer and why) or writes plan.md directly when nothing is open. The SM asks the user, then dispatch 2 with ANSWERS writes plan.md. No third round: anything still open becomes an explicit assumption in plan.md.
3. **Unattended** (no user to ask): the SM labels `needs-you`, comments the questions, and stops.
4. **Modes** (the SM passes MODE): `story` (default), `bug` (repro steps, expected vs actual, the regression criterion), `discovery` (no criteria yet; plan.md lists options with trade-offs and the recommended one, and the SM stops for the user).
5. **Model and tools:** opus, effort high, tools Read, Grep, Glob, Write, `omitClaudeMd: true`. Writes only `work/<n>/plan.md`.
6. **Checkpoint after BA** stays: the SM shows the criteria (max 10 lines) and waits for the user's yes; unattended → `needs-you`.
7. **Lane M until the Tester exists (#6):** BA → checkpoint → Dev → Reviewer. Lane L keeps the bridge until the Architect exists (#7), but its step 1 becomes the BA.
8. **Sources:** Matt Pocock grilling (one question at a time, recommended answer each) and to-spec (problem, solution, user stories, out of scope); Spec Kit clarify (ambiguity taxonomy, max 5 questions, only questions whose answer changes scope, criteria or tests). Attribution in `roles/THIRD_PARTY.md`, Spec Kit's MIT license added to `roles/licenses/`. Source copies: `C:/Users/KONTRA~1/AppData/Local/Temp/claude/s/871095604389/scratchpad/src/` (mp/, speckit/).

## Acceptance criteria
- **AC1** Given the plugin, when `roles/.claude-plugin/plugin.json` is read, then it lists `./ba/agent.md` and every listed agent file exists.
- **AC2** Given `roles/ba/agent.md`, when its frontmatter is parsed, then it has `name: ba`, `model: opus`, `effort: high`, `tools: Read, Grep, Glob, Write` and `omitClaudeMd: true`, and the file is under 12,000 characters (~3K tokens).
- **AC3** Given every role agent file, when a structure test runs (`node --test roles/`), then AC1 and AC2-style checks (name, model, tools present; size cap) pass for all roles, so later roles are checked automatically.
- **AC4** Given a vague story issue, when the BA is dispatched without ANSWERS, then it returns `STATUS: questions` with 1–5 numbered questions, each with a recommended answer, and writes no plan.md.
- **AC5** Given the same issue and ANSWERS, when the BA is dispatched again, then plan.md exists with a goal, scope and out of scope, and every acceptance criterion is a pass/fail `Given / When / Then`.
- **AC6** Given the SM skill, when lane M is picked, then step order is BA → user checkpoint → Dev → Reviewer, and the questions round goes through the SM in the numbered, recommended-answer format.
- **AC7** Given `roles/THIRD_PARTY.md`, then it names grilling, to-spec and Spec Kit clarify with their licenses, and `roles/licenses/` holds the Spec Kit MIT text.

## Out of scope
Tester (#6), Architect (#7), knowledge candidates (#10). Do not bump the plugin version (the SM does it at ship time).
