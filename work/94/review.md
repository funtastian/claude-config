# Review #94
VERDICT: changes-requested
## Checks
- `node --test roles/` → 115 pass, 0 fail
- lint/build → none in this repo (no package.json at root)
- `git status --short` → clean
## Spec
- Slice mode reads a `## Brief` for an epic that has one → met (roles/po/agent.md:27: "look in the comments for one starting `## Brief`. Read it and slice from it")
- Slice mode writes a brief for an epic that has none, before slicing → met (agent.md:27 "if none exists, write and post it first as a comment on the epic"); restricted to project-sized epics, which matches the issue title ("Project-sized ideas get a short brief")
- Template lists exactly problem, users, goals, non-goals, success measures → met (roles/po/ref/slice.md:18-24, five fields, nothing else)
- Slices work from the brief → met (slice.md:16 "slices and their `Done when:` must trace back to it")
- Files limited to agent.md and slice.md, brief.md only if needed → met (no brief.md; decision recorded in implement.md Deviations)
- GitHub as source of truth → met (brief lives as an epic comment; re-slicing a >8-slice epic finds and reuses it)
- Lean rule ("add no instruction that changes no behavior") → partly wrong, see Findings
## Findings
- [Important] roles/po/ref/slice.md:16 "so later slices and the BA can read it" is false: the BA has no Bash/gh tool (roles/ba/agent.md tools: Read, Grep, Glob, Write) and reads only `work/<n>/issue.md`, which the SM writes from the child's title + body (roles/sm/skills/sm/SKILL.md:93), never the parent's comments. The clause promises a hand-off that does not exist and changes no PO behaviour, against the issue's lean rule → delete the purpose clause (keep "Post one comment on the epic, headed `## Brief`."); if the BA should see the brief, that is a separate issue. (confidence 85)
## Minor
- roles/po/agent.md:27 and roles/po/ref/slice.md:16 both say to post the brief as a comment on the epic. agent.md could shorten to "if none exists, write it first per the Brief section of slice.md", so the how lives in one place.
- roles/po/agent.md:27 The PO cannot ask the user, so for a thin epic body it will make up Non-goals and Success measures. One clause like "mark anything not in the epic or its comments as an assumption" would keep invented scope visible. Not required by the spec.
## Knowledge candidates
- Brief: a `## Brief` comment on a project-sized epic (problem, users, goals, non-goals, success measures) that the PO slices from (seen: roles/po/ref/slice.md Brief section)
- Project-sized epic: a new product or area, or likely more than 8 slices; only these get a brief (seen: roles/po/agent.md slice step 1)
## Out of scope
- none
