# Review #97
VERDICT: changes-requested
## Checks
- node --test roles/ → 115 pass, 0 fail
## Spec
- BA prompt names the cap and the flag → met (roles/ba/ref/plan-template.md:53, BA ref instead of agent.md; fine)
- Architect prompt names the cap and the flag → met (roles/architect/agent.md:27)
- PO checklist ties the cap to lane M, no second limit → met (roles/po/ref/slice.md:8; ready.md left to #98, noted in implement.md)
- "the PO slices it" → missing: neither flag reaches the PO (see finding)
- structure.test.js passes → met
## Findings
- [Important] roles/sm/skills/sm/SKILL.md:88 (unchanged) The Architect's `slice it` handback goes to BA `MODE: revise`, which can only edit plan.md ("change only what the conflict requires") and cannot file slices. So the BA either narrows the plan and the cut scope is lost (no issue for it), or asks the user. On the next dispatch architect/agent.md step 3 says "do not raise it again", so the size flag is swallowed and the PO never slices. Under the lean rule the new Architect line changes no outcome until it is routed. → Smallest SM edit, one clause at the start of the line 88 bullet: "A CONFLICT ending `slice it`: skip the BA revise; add label `epic` and dispatch `roles:po` `MODE: slice` as in step 1, report the new issues, stop." The BA flag has the same gap (it sits under Assumptions, and the step 2b checkpoint at line 81 shows only criteria). Lane M has no Architect, so the BA flag is the only guard there. Smallest fix: add "and any split suggestion under Assumptions (the user's yes to it = the same PO slice)" to line 81. Coordinate with #98, which edits this file. (confidence 85)
## Minor
- roles/po/ref/slice.md:8 ": the same limit, not a second one" is filler. "(one fresh context window, about 500 changed lines)" already defines lane M as that size, so the tail adds a remark but no instruction. Drop it.
## Knowledge candidates
- Size cap: an item fits one fresh session, about 500 changed lines, which is the same bound as lane M (seen: roles/po/ref/slice.md:8, issue #97)
## Out of scope
- BA's existing ">10 criteria, suggest a split" flag (plan-template.md:53) had the same no-consumer gap before this change.
