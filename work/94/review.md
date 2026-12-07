# Review #94 (round 2)
VERDICT: changes-requested
## Checks
- `node --test roles/` → 115 pass, 0 fail
- lint/build → none in this repo
- `git status --short` → clean
## Spec
- Slice mode reads a `## Brief` for a project-sized epic, or writes one first if none exists → met (roles/po/agent.md:27)
- Brief template lists exactly problem, users, goals, non-goals, success measures → met (roles/po/ref/slice.md:18-24)
- Slices trace back to the brief → met (slice.md:16)
- Files limited to agent.md and slice.md → met (no brief.md; decision in implement.md Deviations)
- Round 1 Important (false "BA can read it" claim) → fixed. The clause is gone; the new sentence is true (SM writes issue.md from the child's title + body, roles/sm/skills/sm/SKILL.md:93) and gives the PO a real action (copy the bounding goal/non-goal lines into each child body).
- Round 1 Minors → both taken (agent.md now points to slice.md; assumptions get marked).
- Lean rule → one redundant instruction left, see Findings
## Findings
- [Important] roles/po/ref/slice.md:16 "plus `Parent: #<epic>`" adds nothing: the Issue body template in the same file (slice.md:33-34) already opens every child with `## Parent` / `#<epic>: <epic title>`. The instruction changes no behaviour, which breaks the issue's lean rule, and its different format invites a second parent line in the child body → delete ", plus `Parent: #<epic>`" so the sentence ends at "(goal and non-goal)." (confidence 85)
## Minor
- roles/po/ref/slice.md:16 The Issue body template has no slot for the copied goal/non-goal lines. "under `## Parent`" would pin where they go. Not required.
## Knowledge candidates
- Brief: a `## Brief` comment on a project-sized epic (problem, users, goals, non-goals, success measures) that the PO slices from; the bounding lines are copied into each child body (seen: roles/po/ref/slice.md Brief section)
- Project-sized epic: a new product or area, or likely more than 8 slices; only these get a brief (seen: roles/po/agent.md slice step 1)
## Out of scope
- none
