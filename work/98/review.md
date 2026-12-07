# Review #98
VERDICT: approve
## Checks
- `node --test roles/structure.test.js roles/sm/skills/sm/scripts/ roles/po/scripts/` → 119 pass, 0 fail
- `git merge-tree --write-tree main HEAD` → clean, no conflict with #97 (main edits SKILL.md 2b/2d around lines 81 and 88; this branch edits only line 50, step 0)
- No lint or build step in this repo.
## Spec
- AC1 label setup creates `human-step`, lists it, does not create it twice → met (labels.js:21 in STANDARD; `missingLabels` is a set diff on existing names, so a rerun stays idempotent; labels.test.js "run creates human-step ... a rerun does not")
- AC2 unattended skips top-ranked labelled item → met (next.js:29 filter; next.test.js "unattended skips human-step ...")
- AC3 unattended, only labelled items → `BACKLOG EMPTY` → met (next.test.js test goes through `run(['o/r','unattended'])`)
- AC4 attended picks a labelled item → met (`unattended = false` default, `argv[1] === 'unattended'` only; next.test.js "attended still picks human-step" tests both `pickNext` and `run`)
- AC5 PO ready checklist names the label, says when, gives examples → met (ready.md:12: secret, account login, device check; it also excludes decisions and approvals, so the line is concrete)
- AC6 SM skill names `human-step` as unattended-only skip → met (SKILL.md:50); SKILL.md:50 also tells the SM to append `unattended` when it is unattended, and SKILL.md:26 defines unattended as `next unattended` or ralph-loop, so the flag reaches next.js
- AC7 next suite passes → met (see Checks)
- Lean rule → met: one sentence in ready.md, one clause in SKILL.md, a one-line filter in next.js; no unrequested behavior.
## Findings
- none
## Minor
- README.md:18 says `BACKLOG EMPTY` means "every remaining item is done, parked `needs-you`, or blocked". Items labelled `human-step` can now also remain. README was not in the issue's file list, so this is optional.
## Knowledge candidates
- human-step: label for an item with a step only the user can do (secret, login, device); unattended `next` skips it, attended `next` picks it (seen: roles/po/ref/ready.md:12, next.js:29)
## Out of scope
- Items filed in SM step 1a get `ready` without the PO checklist, so they never get `human-step` (SKILL.md step 1a; already recorded in the plan's Findings)
