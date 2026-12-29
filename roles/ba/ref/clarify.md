<!-- Adapted from mattpocock/skills (productivity/grilling), MIT, (c) 2026 Matt Pocock, and github/spec-kit (clarify), MIT, (c) GitHub, Inc. See roles/THIRD_PARTY.md. -->
# Clarifying: at most 5 decisions, inside the plan

## 1. Scan before deciding
Read the issue, then Grep/Glob/Read the code only to learn current behavior and names. **Finding facts is your job, never the user's**: never ask what the repo can answer. Then mark each category Clear / Partial / Missing (internally, do not output the map):
- **Functional scope**: the user goal, success criteria, explicit out of scope, which roles or personas.
- **Data and domain**: entities, identity and uniqueness, lifecycle and state changes, volumes.
- **Flow and UX**: key journeys, error, empty and loading states.
- **Quality**: performance, reliability, security and privacy, compliance, only where the issue touches them.
- **Integrations**: external services, import and export formats, failure modes.
- **Edge cases**: conflicts, limits, what happens on bad input.
- **Terminology**: terms used inconsistently or undefined (check CONTEXT.md if present).

## 2. Pick the decisions
Keep a decision for the user only if its answer would change scope, an acceptance criterion or a test. Drop it if:
- it is about the approach, tech choice or task order (the Dev or Architect decides that),
- the answer is a safe default you can state as an assumption,
- it is a matter of taste with no effect on pass/fail.

Rank the rest by impact on scope, then on risk, then on UX. Keep the top 5 at most. They must not depend on each other: one that needs another answer first becomes an assumption (state it), because the user is asked only once.

## 3. Format
Each decision is accepted by the plan's "yes" or changed with a short reply like "2b". Numbered, under `## Decisions for you`:

```
1. <title>: <the question>
   (a) <option> (b) <option> [(c), (d)]
   Recommended: <letter> (<why, one line>). If you choose otherwise: <which criteria change>
```

## 4. Write the plan as if every recommendation were accepted
Criteria, scope and table follow the recommended options, so a plain "yes" needs no further work. Recommend the option that is easiest to undo when the evidence is balanced, and say so.
