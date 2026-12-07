<!-- Adapted from mattpocock/skills (to-tickets, MIT, Matt Pocock). Modified: condensed, adapted to gh REST and the ready checklist. See roles/THIRD_PARTY.md. -->
# Slicing guide

Break an epic or too-big story into **tracer-bullet slices**: tickets that each declare what blocks them.

## Rules
- Each slice cuts a narrow but COMPLETE path through every layer (data, logic, UI, tests). Never a horizontal slice of one layer.
- Each slice is demoable or verifiable on its own and fits lane M or less (one fresh context window, about 500 changed lines: the same limit, not a second one).
- Do any prefactoring first, as its own slice: make the change easy, then make the easy change.
- Aim for 2 to 8 slices. More than 8 means the epic is itself several epics: slice the first part and say so.
- **Wide refactor exception.** One mechanical change whose blast radius spans the codebase (rename a column, retype a shared symbol) cannot land green as a vertical slice. Sequence it as expand, migrate, contract: add the new form beside the old; migrate call sites in batches (one ticket per package or directory, each blocked by the expand); delete the old form in a ticket blocked by every batch.
- Use the project's domain words (CONTEXT.md, glossary) in titles and bodies. Respect ADRs in the area.
- No file paths or code snippets in bodies: they go stale. Exception: a snippet that pins a decision more exactly than prose (state machine, schema, type shape); trim it to the decision-rich part.

## Brief (project-sized epics only)
Post one comment on the epic, headed `## Brief`. Keep it under a page; slices and their `Done when:` must trace back to it. Mark anything not in the epic or its comments as an assumption. The BA sees only a child's title and body, so copy into each child body the one or two brief lines that bound it (goal and non-goal), under `## Parent`.
```
## Brief
**Problem:** <who hurts, and how>
**Users:** <who the work is for>
**Goals:** <outcomes wanted>
**Non-goals:** <what this will not do>
**Success measures:** <how we will know it worked>
```

## Blocking edges
- A slice lists only the slices that genuinely gate it. No blockers: "None".
- Publish in dependency order (blockers first) so each `Blocked by #n` names a real number.
- Work the frontier: a slice whose blockers are all done can start now.

## Issue body template
```
## Parent
#<epic>: <epic title>

## What to build
<The end-to-end behavior this slice makes work, from the user's view. Not a layer-by-layer list.>

Done when: <one testable sentence>

## Acceptance criteria
- [ ] <criterion>

Blocked by #<n>
```
Omit `Blocked by` when there is none (a line `Blocked by #n` per blocker; `next.js` reads it).

## Publishing with gh (REST only)
1. `gh api repos/R/issues -f title=... -f body=... -f "labels[]=story" -f "labels[]=prio:2"` per slice, in dependency order. Add `ready` only when the slice passes `ready.md`.
2. Append a checklist of the children (`- [ ] #<n> <title>`) to the epic's body with `gh api -X PATCH repos/R/issues/<epic> -f body=...` (read the current body first, keep it), and add the label `epic` to it.
3. Never close the parent.
