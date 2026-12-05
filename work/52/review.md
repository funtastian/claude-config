# Review #52 (round 2)
VERDICT: changes-requested
## Checks
- `node --test` (worktree root) → 333 tests, 332 pass, 0 fail, 1 skipped (pre-existing status-line test, unrelated). The test `PO bootstrap stops unattended before creating the repo and sets origin separately` ran and passed.
- Red on BASE: c8dafcb's roles/po/agent.md has none of `Unattended stop` / `git remote add origin` / `in its own command`, and its SKILL.md:48 has neither `UNATTENDED: yes` nor `park with needs-you` (seen in `git diff c8dafcb...HEAD`), so the new assertions fail without the change.
- No lint or build configured (no package.json).
## Spec
- PO stops before creating the repo when unattended, returns `STATUS: blocked` with "first push needs the user's yes" → met (roles/po/agent.md:37; SKILL.md:48 now passes `UNATTENDED: yes`; test asserts both).
- "The SM labels it `needs-you`" → wrong (see Findings: in this situation there is no repo and no issue to label, so the instruction cannot be carried out).
- Interactive runs unchanged → met (agent.md:37 "Attended runs skip this step").
- `origin` added in its own command before the push → met (agent.md:39).
- Structure test asserts the stop rule and the separate remote step → met (structure.test.js:252-264).
## Findings
- [Important] roles/sm/skills/sm/SKILL.md:48 The new unattended branch says "park with `needs-you` and comment the FINDINGS", but "Park" (SKILL.md:28) means relabel and comment on issue `#<n>` and append `#<n> <reason>` to the run file. At step 0 there is no item yet, and for "first push needs the user's yes" the PO stopped before creating the repo, so there is no GitHub repo, no issue and no label to set. The park cannot be done. Since the pass then ends without the `BACKLOG EMPTY` promise, the ralph-loop re-feeds `next unattended`, bootstrap blocks again every pass, and the run burns iterations until max-iterations, with nothing in the run file for the user. roles/po/agent.md:37 ("The SM labels the issue `needs-you`") has the same gap. → For a blocked bootstrap when unattended, do not park. Append `bootstrap: <FINDINGS>` to the run file, then end the run the same way as `BACKLOG EMPTY`: read and delete the run file, and print the end-of-run summary with that line under "Parked, needs you", followed by the promise. That stops the loop instead of retrying. Reword agent.md:37 to "the SM ends the unattended run and reports it", and change the test assertion `unattended: park with \`needs-you\`` to match. (confidence 85)
## Minor
- roles/structure.test.js:261 The assertion `leave the commit local` pins step-6 fallback text that the issue did not ask for (carried over from round 1; the trigger wording is now fixed).
- roles/po/agent.md:37-38 The unattended stop and "Create the repo" still share step 3, so repo creation has no label of its own (accepted as cosmetic).
## Out of scope
- none
