# Plan #15: Cloud status line

## Goal
Cloud sessions (Claude Code on the web, opened from the Claude phone app) show no status line today, while PC sessions show `model | ctx % | folder | branch[*]`. The user wants the same status line in a phone cloud session. Nobody knows yet whether the phone app renders a status line at all, so this builds the cheap version through the existing cloud setup and lets one real phone session decide: it either shows up, or the issue is closed as "not possible on cloud/phone".

## Scope
- The cloud setup configures a status line for every new cloud session, alongside the rules and hooks it already installs.
- The cloud status line shows the same fields, in the same order and with the same ` | ` separator as the PC status line: model name, `ctx N%`, folder name, git branch with `*` when the working tree has changes.
- Any part whose data is missing is left out, the same way the PC status line does it, with no empty slots or stray separators.
- The status line never breaks a session: bad or empty input gives no error output, and a failed download of the status line during setup does not stop the setup or the session.
- The user checks the result once in a phone cloud session (Claude phone app, Code tab). If it renders, the issue is done; if not, the issue is closed with "not possible on cloud/phone".

## Out of scope
- The browser (claude.ai/code on a desktop or phone browser): not a pass condition either way.
- Any substitute when the phone app shows no status line (no banner, no session-start message, no hook output instead).
- Changes to the PC status line or its fields.
- Reporting the status line in the cloud diagnostics script.

## User stories
1. As the user on my phone, I want a cloud session to show the same status line as on my PC, so that I see model, context use, folder and branch at a glance.
2. As the user, I want a clear yes/no on whether the phone app can show a status line at all, so that the backlog item is either delivered or closed for good.

## Acceptance criteria
- **AC1** Given a cloud environment where the cloud setup has just run successfully, when the installed user-level settings are inspected, then they contain a status line entry of type command, and the script that command runs exists in the installed config.
- **AC2** Given status line input with model display name `Opus 5.5`, context used `42.4` percent and current folder `/home/user/claude-config`, a git repo on branch `main` with one uncommitted change, when the cloud status line runs, then it prints exactly `Opus 5.5 | ctx 42% | claude-config | main*`.
- **AC3** Given the same input as AC2 but with a clean working tree, when the cloud status line runs, then it prints exactly `Opus 5.5 | ctx 42% | claude-config | main`.
- **AC4** Given status line input with no model and no context information, and a current folder `/tmp/scratch` that is not a git repo, when the cloud status line runs, then it prints exactly `scratch` (no separators, no empty parts).
- **AC5** Given empty input or input that is not valid JSON, when the cloud status line runs, then it exits with code 0 and writes nothing to stderr.
- **AC6** Given the inputs of AC2, AC3 and AC4, when the PC status line and the cloud status line each run on them, then their outputs are identical.
- **AC7** Given the status line script cannot be downloaded during cloud setup (network error or missing file), when the setup runs, then it exits with code 0, prints a "could not fetch ... continuing" line for it, and still installs the rules, hooks and settings it installs today.
- **AC8** Given the change is on the branch cloud setup installs from (main by default) and a new cloud session is started from the Claude phone app (Code tab) in a git repo, when the user looks at the session screen, then a status line with model, `ctx N%`, folder and branch is visible. (Manual check by the user; this is the issue's "done when".)
- **AC9** Given the AC8 check shows no status line in the phone app, when the issue is wrapped up, then the issue carries a comment stating "not possible on cloud/phone" and is closed, and no substitute feature has been added.

## Assumptions
- AC8 can only be checked by the user on a real phone; the Dev and Reviewer verify AC1 to AC7 locally and hand AC8 to the user at the checkpoint.
- If the cloud session's status line input lacks a field (for example no context percentage), leaving that part out still counts as a pass for AC8, per answer 2.
- The context percentage is rounded to a whole number, as on the PC (42.4 shows as 42%, 42.5 as 43%).
- Only sessions started after the change reach main pick it up; already running cloud sessions are not covered.
- If AC9 applies, the cloud status line config stays in place (it is harmless and may start rendering in a later app version); removing it would be a separate issue.

## Answers
- Does web or phone render a status line? -> Unknown from the docs; build the cheap version via the cloud settings and setup, the user checks on a phone; if it does not render, record "not possible on cloud/phone" on the issue and close it. No substitute feature.
- Same content as the PC status line? -> Yes: same fields and order, missing parts left out the same way.
- Which client is the pass condition? -> The Claude phone app (Code tab) only; the browser is not a pass condition.
