<!-- Adapted from mattpocock/skills (productivity/grilling), MIT, (c) 2026 Matt Pocock, and github/spec-kit (clarify), MIT, (c) GitHub, Inc. See roles/THIRD_PARTY.md. -->
# Clarifying: one question round, at most 5 questions

## 1. Scan before asking
Read the issue, then Grep/Glob/Read the code only to learn current behavior and names. **Finding facts is your job, never the user's**: never ask what the repo can answer. Then mark each category Clear / Partial / Missing (internally, do not output the map):
- **Functional scope**: the user goal, success criteria, explicit out of scope, which roles or personas.
- **Data and domain**: entities, identity and uniqueness, lifecycle and state changes, volumes.
- **Flow and UX**: key journeys, error, empty and loading states.
- **Quality**: performance, reliability, security and privacy, compliance, only where the issue touches them.
- **Integrations**: external services, import and export formats, failure modes.
- **Edge cases**: conflicts, limits, what happens on bad input.
- **Terminology**: terms used inconsistently or undefined (check CONTEXT.md if present).

## 2. Pick the questions
Keep a question only if its answer would change scope, an acceptance criterion or a test. Drop it if:
- it is about the approach, tech choice or task order (the Dev or Architect decides that),
- the answer is a safe default you can state as an assumption,
- it is a matter of taste with no effect on pass/fail.

Rank the rest by impact on scope, then on risk, then on UX. Keep the top 5 at most. Ask the whole frontier in one round: questions that do not depend on each other's answers. A question that needs another answer first becomes an assumption (state it), because there is no second round.

## 3. Format
Each question answerable by "yes" (accepting your recommendation) or a short phrase. Numbered:

```
1. <question title>: <the question; for choices, give 2-4 options>
   Recommended: <your answer> (<why, one line>)
```

## 4. After the answers (dispatch 2)
Fold every answer into plan.md. Anything still open becomes an entry under `## Assumptions`, worded so the user can overrule it at the checkpoint. Never ask a second round.
