# Review #93
VERDICT: changes-requested
## Checks
- `node --test roles/` → 115 pass, 0 fail (includes structure.test.js)
- No lint or build in this repo for role prompts.
## Spec
- BA prompt asks for UX criteria on UI items only → met (roles/ba/agent.md:27, gated on "if the issue changes what a user sees")
- Plan template asks for UX criteria on UI items only → met (roles/ba/ref/plan-template.md:52)
- UX criteria cover flows, states, accessibility → met (key flow, loading/empty/error, keyboard, screen-reader basics)
- Optional mockup → partly met, as a deliberate narrowing: the BA does not draw a mockup but suggests one for `frontend-design` under Assumptions. "Done when" does not require a mockup, so this does not block. implement.md still says "Deviations: none" (see Minor).
- structure.test.js passes → met
- Lean rule ("add no instruction that changes no behavior") → wrong. See the Important finding.
## Findings
- [Important] roles/ba/agent.md:27 The added clause repeats plan-template.md:52. Both list the states (loading, empty, error), the key flow, keyboard and screen-reader basics, and both state the UI-only gate. The parenthetical "none for items that change nothing a user sees" also repeats the sentence's own "if the issue changes what a user sees" condition. The template line repeats it again ("Skip all of this for items that change nothing a user sees" after "**UI items only**"). So the states list now lives in three files (lean.md, agent.md, plan-template.md), and none of the repeats changes behavior. That breaks the issue's lean rule and means future edits have to touch every copy. → Fix: keep the list in one place, the template. Shorten agent.md step 3 to e.g. "if the issue changes what a user sees, the UX criteria in plan-template.md;". In plan-template.md:52, drop the sentence "Skip all of this for items that change nothing a user sees." (confidence 85)
## Minor
- roles/ba/ref/plan-template.md:52 The 10-criteria cap still holds, because the cap line is unchanged and applies to every item. But a UI item now needs up to 6 UX criteria (flow, 3 states, keyboard, screen reader), which leaves about 4 for functional behavior. Expect more "split" suggestions on UI items. This is acceptable, but the user should know about it.
- roles/ba/ref/plan-template.md:52 "screen-reader basics (labels, announced state changes)" bundles two behaviors into one criterion, which strains the "one behavior per criterion" rule two lines above. Consider "labels" only, or let the item decide.
- work/93/implement.md "Deviations: none". The issue says the BA writes a mockup, but the change has the BA suggest one for `frontend-design` instead. Per the issue's lean rule, record that decision.
## Knowledge candidates
- UI item: an item that changes what a user sees; only these get UX criteria (loading/empty/error states, key flow, keyboard, screen reader) (seen: roles/ba/ref/plan-template.md:52, roles/ref/lean.md)
- Criteria cap: at most 10 acceptance criteria (AC1..AC10) per plan; more means split the issue (seen: roles/ba/ref/plan-template.md:53)
## Out of scope
- none
