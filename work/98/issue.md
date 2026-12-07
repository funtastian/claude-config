# #98 Human-step flag: mark items only the user can finish, unattended runs skip them

## Parent
#92: Roles: adopt six ideas from BMAD

## What to build
Items with a step only the user can do are marked when filed (a label). Unattended runs skip them instead of parking them half-done.

Files: roles/sm/skills/sm/scripts/next.js and its test, roles/sm/skills/sm/scripts/labels.js, roles/sm/skills/sm/SKILL.md, roles/po/ref/ready.md.

Done when: labels.js creates the label, next.js skips marked items in an unattended run (test covers it), and the PO ready checklist says when to set it.

Lean rule: add no instruction that changes no behavior; if a step proves not worth it, record that decision here instead.
