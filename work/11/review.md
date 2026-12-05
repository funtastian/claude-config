# Review #11 (round 2)
VERDICT: approve
## Checks
- `node --test roles/` → 88 tests, 88 pass, 0 fail
- lint / build → none in this repo (no root package.json)
- `git status --short` → clean before writing this file
## Round 1 findings
- Important 1 (missing earlier stage left the prod gate undefined) → fixed. release-gates.md:13 now says that a missing earlier stage's checks still apply, and that a check needing that stage deployed becomes an override with the user's stated reason. This fails closed: prod on a project without staging needs an explicit, recorded reason. The phrase is asserted in structure.test.js ("A missing earlier stage").
- Important 2 (clean tree vs. the role's own work/ files) → fixed. release-gates.md:14 defines the check as `git status --porcelain` empty except this release's `work/<n>/deploy.md` and `work/<n>/release-notes.md`, with HEAD equal to the remote default branch. These are exactly the two files agent.md:16-17 and :24 write, so the check no longer conflicts with the role's own output and excuses nothing else. The phrase is asserted in the test ("git status --porcelain").
## Spec
- Issue: release-gates file with dev, staging, prod → met (release-gates.md:3-9)
- Issue: a later gate is never weaker → met (release-gates.md:12-13; missing stages are now covered)
- Issue: each stage needs the user's yes → met (release-gates.md:17; agent.md:21; SKILL.md:152)
- Issue: overrides need a stated reason → met (release-gates.md:13, 16; agent.md:26; SKILL.md:152)
- Issue: release notes via the `changelog` skill → met per plan decision 2 (the skill's format). Recorded as a deviation in implement.md.
- Issue: `omitClaudeMd: true` → met (agent.md:6, asserted in the test)
- AC1 → met (plugin.json; structure.test.js "plugin lists the release agent"; 88/88 pass)
- AC2 → met (release-gates.md; structure.test.js "release gates define cumulative stages...")
- AC3 → met (agent.md:13, 21-26, 29-36)
- AC4 → met (SKILL.md:149-153)
- AC5 (behavioral) → not verified here. The plan defers it to the SM after merge. The fixture script part is covered by roles/release/fixture.test.js.
- Scope creep → none found. The round-2 commit 23b2f3c touches only release-gates.md, the gates test and implement.md.
## Findings
- none
## Minor
- roles/release/agent.md:21 vs roles/sm/skills/sm/SKILL.md:152: the agent expects `STAGE=<name>`, but the SM sends `STAGE: <name>`. The mismatch fails closed, but the two files should use one syntax (carried over from round 1).
- roles/release/agent.md:10: nothing says what to do when MODE is missing or unknown. Add a fail-closed rule (carried over).
- roles/release/agent.md:21: `APPROVED=yes (user, <date>)` does not name the stage, so the one-yes-per-stage rule rests entirely on the SM (carried over).
- roles/release/agent.md:26: the override reason has no named input field, such as `OVERRIDE: <check>: <reason>` (carried over).
- roles/release/fixture.test.js:16: the test name says "prepare is read-only", but the test only checks the fixture's static state. Rename it (carried over).
## Out of scope
- Prompt-only enforcement: Bash is unrestricted, so the no-deploy-in-prepare and STAGE/APPROVED rules have no hard guard. A PreToolUse hook could add one.
- roles/README.md token budget has no Release row yet. Add one after the first native release dispatch.
