# #97 Size cap: flag items over about 500 changed lines for slicing

## Parent
#92: Roles: adopt six ideas from BMAD

## What to build
An item should fit one fresh session, about 500 changed lines. The BA or Architect flags anything larger and the PO slices it.

Files: roles/ba/agent.md, roles/architect/agent.md, roles/po/ref/ready.md or slice.md (shares PO text with #2; overlaps #1 and #3 in the BA files).

Done when: the BA and Architect prompts name the cap and the flag, the PO checklist ties it to the lane M rule without a second, conflicting limit, and structure.test.js passes.

Blocked by #94

Lean rule: add no instruction that changes no behavior; if a step proves not worth it, record that decision here instead.
