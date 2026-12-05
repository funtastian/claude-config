# Review #11
VERDICT: changes-requested
## Checks
- `node --test roles/` → 88 tests, 88 pass, 0 fail (includes the 3 new structure tests and 2 fixture tests)
- lint / build → none in this repo (no package.json at root)
- `git status --short` → clean before writing this file
## Spec
- Issue: release-gates file with dev, staging, prod → met (roles/release/ref/release-gates.md:3-9)
- Issue: a later gate is never weaker → met as text (release-gates.md:12), but see finding 1 for stages a project lacks
- Issue: each stage needs the user's yes → met (release-gates.md:15; agent.md:21; SKILL.md:152-153)
- Issue: overrides need a stated reason → met (release-gates.md:14; agent.md:26; SKILL.md:152)
- Issue: release notes via `changelog` skill → met per plan decision 2 ("the changelog skill's format"): the format is restated in release-gates.md:17-18 and agent.md:17, and the skill itself is not invoked. This deviation is recorded in implement.md.
- Issue: `omitClaudeMd: true` → met (agent.md:6, asserted in structure.test.js)
- AC1 plugin.json lists `./release/agent.md`, sonnet, omitClaudeMd, tests pass → met (plugin.json:6, structure.test.js "plugin lists the release agent", 88/88 pass)
- AC2 three stages, cumulative checks, never-weaker, override-needs-reason → met (release-gates.md), with gaps in findings 1 and 2
- AC3 prepare forbids deploy commands; run requires STAGE and APPROVED and runs exactly one stage; return block matches decision 5 → met (agent.md:13, 21, 23, 29-36)
- AC4 SM: prepare only with a deploy setup, asks per stage, no `run` without an explicit yes, unattended → needs-you → met (SKILL.md:148-153)
- AC5 behavioral (prepare leaves no markers; run dev leaves only dev.marker) → not verified here. The plan defers it to the SM after merge. Only the fixture script's part is tested (fixture.test.js).
- Safety question from the SM: in the text, no path runs a stage without STAGE + APPROVED (agent.md:21 fails closed to `gate-failed`), and prepare mode only allows tests, the build and `git log` (agent.md:13). The SM never dispatches `run` unattended or without an explicit per-stage yes (SKILL.md:152-153). All of this is enforced only by the prompt: the agent has unrestricted Bash. The plan accepts that. Minor items 1-3 tighten the input handling.
- Scope creep → none found
## Findings
- [Important] roles/release/ref/release-gates.md:9 together with :3 ("Only the stages the project has exist"): the prod gate requires "all staging checks + staging verified in this release". For a project with no staging stage, which is common (for example, one VPS target), this gate is undefined. Read strictly, prod can never pass without an override. Read loosely ("staging doesn't exist, so N/A"), prod deploys with no prior stage verified. This is a fail-open reading on the most irreversible stage, and the agent picks between the two readings at run time. → State the rule for missing earlier stages explicitly. For example: "A missing earlier stage's checks still apply, except checks that need that stage deployed (such as 'staging verified'). Each of those becomes an override that needs the user's stated reason, recorded in deploy.md." Add the phrase to the gates test. (confidence 80)
- [Important] roles/release/ref/release-gates.md:9 "clean tree on the merged default branch" conflicts with agent.md:16-17 and :24. Prepare writes `work/<n>/deploy.md` and `work/<n>/release-notes.md` into WORKTREE, which is the merged checkout (SKILL.md:150), and run appends to deploy.md. `work/` is tracked and not ignored (`git ls-tree ea618b5 work/` lists it; `git check-ignore work/11/deploy.md` exits 1). The tree is therefore never clean at prod time. The agent either fails the prod gate every time or makes up its own definition of "clean", and that definition could also excuse other uncommitted changes. → Define the check precisely in release-gates.md. For example: "clean tree: `git status --porcelain` shows nothing except this release's `work/<n>/deploy.md` and `work/<n>/release-notes.md`; HEAD equals the remote default branch." Alternatively, write the two files outside the checkout. (confidence 80)
## Minor
- roles/release/agent.md:21 vs roles/sm/skills/sm/SKILL.md:152: the agent requires `STAGE=<name>`, but the SM passes `STAGE: <name>` (and `MODE: run`, then `APPROVED=yes (...)`). A literal reading of "Missing or different" rejects a legitimate run. This fails closed, but the syntax should be one form in both files.
- roles/release/agent.md:10: a missing or unknown MODE is not handled. Add "Any other MODE, or none: do nothing, return `STATUS: gate-failed` naming it" so the agent never guesses a mode.
- roles/release/agent.md:21 and SKILL.md:152: `APPROVED=yes (user, <date>)` does not name the stage, so the one-stage-per-yes rule (release-gates.md:15) depends entirely on the SM. Consider `APPROVED=yes (user, <stage>, <date>)`, with the agent checking that it matches STAGE.
- roles/release/agent.md:26: the override reason "passed in by the SM" has no named input (for example, `OVERRIDE: <check>: <reason>`), so the SM and the agent can format it differently.
- roles/release/fixture.test.js:158: the test name claims "prepare is read-only", but the test only checks that the fixture has no committed `markers/` and that it defines the three scripts. Rename it to describe what it checks.
## Out of scope
- Prompt-only enforcement: prepare mode's no-deploy rule and run mode's STAGE/APPROVED requirement have no hard guard, because Bash is unrestricted. A PreToolUse hook could block deploy commands for the release agent unless a run approval is present. This hardening idea is beyond plan #11.
- roles/README.md token budget has no Release row (no measurements exist yet); add one after the first native release dispatch.
