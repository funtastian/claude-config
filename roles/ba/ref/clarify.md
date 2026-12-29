<!-- Adapted from mattpocock/skills (productivity/grilling), MIT, (c) 2026 Matt Pocock, and github/spec-kit (clarify), MIT, (c) GitHub, Inc. See roles/THIRD_PARTY.md. -->
# Clarifying: at most 5 decisions, made and shown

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
Show a decision to the user only if its answer would change scope, an acceptance criterion or a test. Drop it if:
- it is about the approach, tech choice or task order (the Dev or Architect decides that),
- the answer is a safe default you can state as an assumption,
- it is a matter of taste with no effect on pass/fail.

Rank the rest by impact on scope, then on risk, then on UX. Keep the top 5 at most. They must not depend on each other: one that needs another answer first becomes an assumption (state it), because the list is read once.

## 3. Format
Numbered, under `## Decided for you`, so the user can object with a short reply like "2b":

```
1. <title>: (<letter>) <what you chose> (<why, one line>)
   Alternatives: (a) <option> (b) <option> [(c), (d)]. Choosing one changes: <which criteria>
```

## 4. How to decide
Criteria, scope and table follow your choices. When the evidence is balanced, take the option that is easiest to undo and say so. Never decide to delete user data, spend money or publish something: leave it out of scope and say so in the list.
