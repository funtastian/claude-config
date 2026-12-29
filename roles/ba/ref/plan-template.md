<!-- Adapted from mattpocock/skills (engineering/to-spec), MIT, (c) 2026 Matt Pocock. See roles/THIRD_PARTY.md. -->
# plan.md: template and criteria rules

Business side only: **no approach, no tasks, no file list.** The Dev (lane M) or Architect (lane L) owns the how. Use the project's own vocabulary (CONTEXT.md, existing names); no file paths or code snippets.

## Template (mode story)
```
# Plan #<n>: <title>
## Goal
<the problem from the user's view and the outcome, 2-4 lines>
## Scope
- <behavior that is in>
## Out of scope
- <what this deliberately does not do>
## Findings
- <side finding noticed on the way, with why it matters; omit the section if none>
## User stories
1. As <actor>, I want <capability>, so that <benefit>
## Acceptance criteria
- **AC1** When <trigger>, the <system> shall <observable response>

| AC | Input | Expected output | Test |
|----|-------|-----------------|------|
| AC1 | <input> | <exact output> | <command, click or test that checks it> |
## Decisions for you
<numbered, as in clarify.md section 3; the criteria above assume the recommended options; omit if none>
## Assumptions
- <small choice you made, with the default taken; or "none">
## Knowledge candidates
- <term or rule>: <one-line definition> (seen: <where>); omit the section if none
## Answers
<decision -> answer, one line each; written in mode revise, else omit>
```

## Mode bug
Replace Goal and User stories with:
```
## Reproduction
1. <step>
## Expected
<what should happen>
## Actual
<what happens>
```
The first criterion is the regression criterion: the requirement that fails today and passes once fixed.

## Mode discovery
No criteria yet. Write `## Options`: each option with its trade-offs, then `Recommended: <option>, because <reason>`. Return `CRITERIA: 0`. The SM stops for the user's decision.

## Criteria rules
- Each criterion is pass/fail: one observer could check it with a command, a click or a test and get a yes or no. No "fast", "easy", "robust", "properly" without a number or example.
- One behavior per criterion, one table row per criterion; observable results only (what the user or caller sees), never internals.
- Cover the main path, plus the error or empty case where the issue implies one. Every item under Scope maps to at least one criterion, every criterion to a Scope item.
- **UI items only** (the item changes what a user sees): besides the state criteria, add the key flow end to end, keyboard operation and screen-reader basics (labels, announced state changes) as ordinary criteria. A mockup is optional: if one would settle a criterion, add a line under Assumptions suggesting it for `frontend-design`; do not draw it.
- Number them AC1..ACn, at most 10; if more are needed, or the issue looks over about 500 changed lines (one fresh session), it is too big: say so under Assumptions and suggest a split.
- If the issue itself already lists "Done when", turn it into criteria; do not invent extra scope.
