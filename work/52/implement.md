# Implement #52
## Summary
PO bootstrap now stops unattended before creating the repo (blocked, "first push needs the user's yes"), adds `origin` in its own command before the push, and leaves the BACKLOG.md migration commit local when the push is refused (reported under FINDINGS so the SM labels needs-you).
## Behaviors
- Unattended stop before repo creation, separate remote step, local final commit → `PO bootstrap stops unattended before creating the repo and sets origin separately` (written together with the edit; not run red first)
## Verification
node --test → all pass, 0 failed (see commit)
## Deviations
none. Only roles/po/agent.md and roles/structure.test.js changed; no SKILL.md edit, no version bump. The PO learns of unattended mode via "UNATTENDED in the prompt", which the SM must pass (SKILL.md untouched per instruction).
## Out of scope
- roles/sm SKILL.md does not yet tell the SM to pass UNATTENDED to the PO or to label needs-you on this blocked reason.
