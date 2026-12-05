# Review #52
VERDICT: changes-requested
## Checks
- `node --test` (worktree root) → 333 tests, 332 pass, 0 fail, 1 skipped (`output matches the PC status line script on the same inputs`, unrelated to this change). The new test `PO bootstrap stops unattended before creating the repo and sets origin separately` ran and passed.
- `git show c8dafcb:roles/po/agent.md | grep -c -e "Unattended stop" -e "git remote add origin" -e "in its own command"` → 0, so the new test fails on BASE (it is red-capable).
- No lint or build configured (no package.json).
## Spec
- PO stops before creating the repo when the SM runs unattended, returns `STATUS: blocked` with "first push needs the user's yes" → wrong. The rule is in roles/po/agent.md:37, but it fires only on "UNATTENDED in the prompt", and nothing sends that: roles/sm/skills/sm/SKILL.md:48 dispatches `roles:po` with `MODE: bootstrap` and the project folder only. In a real unattended run the PO never sees UNATTENDED, creates the repo, and the push is refused. That is the exact symptom #52 reports.
- "The SM labels it `needs-you`" → missing. SKILL.md:48 still says that on `STATUS: blocked` the SM shows the FINDINGS to the user and stops. It does not say to park (label `needs-you`) when unattended.
- Interactive runs unchanged → met (agent.md:37 "Attended runs skip this step").
- `origin` added in its own command before the push → met (agent.md:39).
- Structure test asserts the stop rule and the separate remote step → met (structure.test.js:252-260; it is red on BASE).
## Findings
- [Important] roles/sm/skills/sm/SKILL.md:48 The new unattended stop can never fire. The PO only acts on "UNATTENDED in the prompt" (roles/po/agent.md:37), and the SM's bootstrap dispatch never adds it. The issue's Change ("when the SM runs unattended, the PO stops … The SM labels it `needs-you`") is therefore not delivered, and the reported empty-repo bug still happens in unattended runs. implement.md lists this under Out of scope, but it is part of #52's own Change text. → In SKILL.md:48, add: when unattended, include `UNATTENDED` in the `roles:po` bootstrap dispatch, and on `STATUS: blocked` park the item (per "Unattended runs": `needs-you`, comment the FINDINGS) instead of asking. Then extend the structure test to assert that SKILL.md passes UNATTENDED to the PO bootstrap. (confidence 88)
## Minor
- roles/po/agent.md:41 The added step-6 fallback is not in the issue, and its trigger "(push to main, unattended)" cannot happen: an unattended run already stopped at step 3, before any repo or push. Either drop "unattended" (so it covers an attended user saying no) or drop the sentence. The test assertion `leave the commit local` (structure.test.js:259) pins this unrequested text.
- roles/po/agent.md:37-38 The unattended stop and "Create the repo" now share step 3 under the bold "Unattended stop" label, so the repo-creation step has no heading of its own. Splitting it into 3a/3b would read more clearly.
## Out of scope
- none
