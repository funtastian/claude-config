# Release
- Update the main checkout's default branch, then dispatch `roles:release` with `MODE: prepare`, ISSUE, WORKTREE (the merged checkout).
- `STATUS: none`: stop. `STATUS: prepared`: show the stages and release notes in at most 10 lines, link deploy.md.
- For each stage in order, ask the user: "Run <stage>?". Only on an explicit yes for that stage dispatch `roles:release` with `MODE: run`, `STAGE: <name>`, `APPROVED=yes (user, <date>)`. Silence, "later" or a yes for another stage is not a yes. On `STATUS: gate-failed` report the failed check and stop; an override needs the user's stated reason, which you pass on.
- Unattended: never dispatch `run`. Label the issue `needs-you` and comment the path to the prepared deploy.md and which stages await the user's yes.
