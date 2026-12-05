# Plan #11: Release role with gated stages

Written by the SM (bridge). Approved by the user in chat on 2026-12-05 ("finish up the entire backlog … merging is approved"); open questions answered with the epic #1 design (checkpoints before every release step; deploys always stay with the user's yes).

## Goal
For projects with a deploy setup, a Release role prepares a release after merge (deploy.md + release notes) and then runs one stage at a time (dev → staging → prod), each only after the user's yes and only when its gate passes.

## Decisions
1. **Agent:** `roles/release/agent.md`, sonnet, effort medium, tools Read, Grep, Glob, Bash, Write, `omitClaudeMd: true`.
2. **Two modes** (SM passes MODE):
   - `prepare`: detect the deploy setup (deploy/release scripts in package.json, Makefile targets, `deploy*` scripts, CI deploy workflows, Docker/compose, Caddy/systemd/rsync/ssh targets); write `work/<n>/deploy.md` with the stages found, each stage's exact command, its gate checks, smoke check and rollback; write release notes (the `changelog` skill's format: user-facing, grouped Added/Changed/Fixed, from the commits since the last tag or deploy). Runs only read-only commands and checks (tests, build, `git log`). Never runs a deploy command in this mode. No deploy setup found → `STATUS: none`, nothing written.
   - `run` with `STAGE=<name>` and `APPROVED=yes (user, <date>)`: re-check that stage's gate, run exactly that stage's command, run its smoke check, append the result to deploy.md. Gate fails → stop without deploying (`STATUS: gate-failed`).
3. **Release gates** (new ref file `roles/release/ref/release-gates.md`): stages dev, staging, prod (only those the project has). Each later gate includes every check of the earlier ones and adds its own; a gate is never weaker than the one before (dev: tests pass; staging: + build + smoke on staging; prod: + staging verified in this release + rollback written + clean tree on the merged default branch). An override (skipping a check) needs the user's stated reason, recorded in deploy.md; the role never overrides on its own.
4. **SM skill:** a new final step after the user merges the PR: if the project has a deploy setup, dispatch Release `prepare`; show the stages and notes (≤ 10 lines); for each stage ask the user, and only on an explicit yes dispatch `run` for that stage. Unattended: never run a stage; label `needs-you` with the prepared deploy.md.
5. **Return block:** `STATUS: prepared | none | deployed | gate-failed`, `FILE: work/<n>/deploy.md or none`, `STAGES: <names>`, `NOTES: <path to release notes or none>`, `NEXT: <next stage awaiting yes, or none>`.

## Acceptance criteria
- **AC1** Given plugin.json, then it lists `./release/agent.md`, and `node --test roles/` passes (structure test checks `model: sonnet`, `omitClaudeMd: true`).
- **AC2** Given `roles/release/ref/release-gates.md`, then it defines the three stages with cumulative checks, the never-weaker rule and the override-needs-reason rule.
- **AC3** Given the agent file, then `prepare` mode forbids deploy commands, `run` mode requires STAGE and APPROVED and runs exactly one stage, and the return block matches decision 5.
- **AC4** Given the SM skill, then after merge it dispatches `prepare` only for projects with a deploy setup, asks per stage, and never dispatches `run` without the user's explicit yes (unattended → `needs-you`).
- **AC5** (behavioral, SM after merge) Given a fixture project whose deploy script writes a marker file per stage, when `prepare` runs, then deploy.md and release notes exist and no marker file exists; when `run STAGE=dev` runs with a yes, then only the dev marker exists.

## Out of scope
Real deployments of any project in this item. Plugin version bump (SM does it at ship).
