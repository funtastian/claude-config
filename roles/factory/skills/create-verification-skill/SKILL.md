---
name: create-verification-skill
description: Teach a repo to prove changes in the running app. Generates a project skill `.claude/skills/verify-<app>/` with exact launch, drive, evidence and cleanup steps, and proves it once. Use for /roles:create-verification-skill.
disable-model-invocation: true
---
<!-- Adapted from cursor/plugins (pstack, create-verification-skill), MIT, (c) 2026 Lauren Tan. See roles/THIRD_PARTY.md. -->

# Create a verification skill

Tests show that the code does what its author expected. This skill gives the Tester a scripted way to run the real app like a user and record what happened. The reader is an agent that has never seen the app.

This is a work item: run it through `/roles:sm` (lane M), so it gets an issue, a review and a PR. The files sit under `.claude/`, so the merge gate always holds that PR for the user.

## 1. Learn it from the repo
Ask the user only what the repo cannot answer.
- **Surface:** what a user touches (CLI, web UI, API, library). Pick the main one, note the others.
- **Run:** the documented start command, ports, settings, seed data.
- **Drive:** an existing harness first (Playwright specs, HTTP endpoints, scripts), else the simplest: a shell for a CLI, HTTP for a service, a browser for a UI.
- **Observe:** output, exit codes, files, database rows, screenshots.
- **Isolate:** a temporary data folder and free ports, so a run never touches the user's real data or a running instance. Not possible: say so in the skill and refuse to run beside a live one.

**Never use real accounts, real money, production data or live credentials.** If the app can trade, pay, send or publish, the skill drives only its paper, sandbox or fake mode, checks that this mode is on before every run, and stops if it cannot tell. Do not trust the name of a dry-run mode: observe what it leaves out.

## 2. Write `.claude/skills/verify-<app>/SKILL.md`
Frontmatter with `name` and a `description` that says when to use it. Then, with real commands and no placeholders:
- **Launch:** from an empty data folder to usable, and how to tell it is usable.
- **Doctor:** one read-only check that this instance is worth driving (version, safe mode, own data folder).
- **Drive:** how to perform an action.
- **Evidence:** what to save and where (`work/<n>/evidence/`). Record the action and the resulting state, including side effects such as files and rows. No secrets.
- **Cleanup:** stop only what this run started; remove its scratch data, never the evidence.

Add `features/<feature>.md` for the 3 to 5 main features: what it is, how a user reaches it, how to drive it, which observable end state proves it, and its pitfalls.

## 3. Prove it
Run it end to end once: launch, doctor, one feature, evidence, cleanup. Then check that the evidence is still there and nothing is left running. Then break that feature on purpose in a scratch copy and confirm that the skill notices. A skill that never ran is a draft; say so instead of handing it over as done.

## 4. Offer the switch
Once the PR is merged, tell the user that `"liveProof": true` in `.factory.json` makes the merge gate require this proof. Do not set it yourself.
