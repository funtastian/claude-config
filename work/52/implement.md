# Implement #52
## Summary
PO bootstrap stops unattended before creating the repo (blocked, "first push needs the user's yes"), adds `origin` in its own command before the push, and leaves the BACKLOG.md migration commit local when the push is refused. Round 2: the SM now passes `UNATTENDED: yes` to the PO bootstrap and parks with `needs-you` on blocked.
## Behaviors
- Unattended stop before repo creation, separate remote step, local final commit → `PO bootstrap stops unattended before creating the repo and sets origin separately`
- SM passes UNATTENDED and parks on blocked → same test (two added assertions on SKILL.md)
## Verification
node --test → 333 tests, 332 pass, 0 fail, 1 skipped (pre-existing)
## Deviations
Round 2 edits roles/sm/skills/sm/SKILL.md (bootstrap line only), as the coordinator allowed. No version bump.
## Review round 2
- [Important] unattended stop can never fire → fixed: SKILL.md:48 adds `UNATTENDED: yes` to the dispatch and parks with `needs-you` on blocked; test asserts both.
- [Minor] step-6 trigger "unattended" → fixed: now "(push to main)".
- [Minor] 3a/3b split → not done (cosmetic, avoids renumbering).
## Out of scope
- none

## Review round 3
- [Important] step 0 park impossible (no item, no repo), loop would retry → fixed: unattended blocked bootstrap appends `bootstrap: <FINDINGS>` to the run file and ends the run (summary, `<promise>BACKLOG EMPTY</promise>`, then `blocked at bootstrap: <reason>, needs you`); no labelling. agent.md reworded; structure test updated. Verification: node --test → 333 tests, 332 pass, 0 fail, 1 skipped.
