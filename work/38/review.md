# Review #38
VERDICT: approve
## Checks
- `node --test roles/` → 106 tests, 106 pass, 0 fail (includes the new "SM resume rules" test)
- lint / build → none in this repo (no package.json or lint config)
- `git status --short` → clean
## Spec
- SKILL.md states the rule for an existing `work/<n>/plan.md` (skip the BA, go to the checkpoint or the next step) → met (roles/sm/skills/sm/SKILL.md:70; test roles/structure.test.js:356-363 asserts "`work/<n>/plan.md` already exists: skip the BA")
- SKILL.md states how the SM collects answers for a `needs-you` item parked after BA questions and re-dispatches the BA with ANSWERS → met (SKILL.md:70 "latest comment by the repo owner after the park comment (none: stay parked)" and "dispatch the BA with those as ANSWERS"; both phrases asserted in the test)
- Resuming an answered `needs-you` item continues without asking again → met as wording, SKILL.md:70 "do not ask again". This is also enforced by the BA contract: roles/ba/agent.md:26 says the BA never returns `questions` when ANSWERS is given. The behavior itself can't be tested beyond the wording.
- Scope: only SKILL.md (1 line) and the test changed. Nothing unrequested was added. The missing plugin version bump is correct: the SM bumps the version at PR time (SKILL.md:143).
## Findings
- none
## Minor
- work/38/implement.md: says "only the wording 'do not ask again' is asserted", but the test at roles/structure.test.js:356-363 doesn't assert "do not ask again" or "(none: stay parked)". Adding `assert.match(sec, /do not ask again/)` would make the claim true.
- roles/sm/skills/sm/SKILL.md:70: "(none: stay parked)" also applies to attended runs. A user who runs `/roles:sm <n>` without first commenting answers gets no prompt, although attended mode could simply ask them. The spec doesn't require this, so it doesn't block.
- roles/sm/skills/sm/SKILL.md:70: "the next step if the user already said yes" doesn't say where that yes comes from after an unattended checkpoint park (SKILL.md:81). Presumably it comes from the same owner-comment source; stating that would remove the ambiguity.
## Out of scope
- none
