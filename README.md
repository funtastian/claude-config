# claude-config

Portable, secret-free Claude Code config: one source of truth for the PC and for cloud sessions started from the phone (claude.ai/code).

## What's here
- `global/CLAUDE.md`: personal global rules. It sits in a subfolder so sessions *inside* this repo don't load it twice.
- Merge gate (`roles/sm/skills/sm/scripts/merge-gate.js`): squash-merges a PR only with green CI, an approving review of the final code, a passing `test.md` (lanes M and L), no changes beyond text and tests in lane T, and only if it touches nothing on the hold list: auth, security and secrets; migrations and data deletion; dependencies; CI and kitchen rules; plus the repo's own paths. New features always wait for you; only bug fixes and chores merge by themselves. **Off by default.** A repo opts in with `.kitchen.json` on its default branch: `{"autoMerge": true, "liveProof": false, "hold": [{"name": "risk limits", "paths": ["src/risk/", "limits.yaml"]}]}` (a folder ends in `/`, no wildcards; `liveProof` also asks for proof from the running app in `test.md`). If the default branch got code since the PR's CI ran, the gate updates the PR branch and waits for a new CI run. Try it on any PR without merging: `node merge-gate.js <owner/repo> <pr> <issue> <lane> --dry-run`.
- PR triage (`pr-triage.js`, or `/roles:sm triage`): gives every open PR one default triage label and one comment with the reasons: `needs-triage` (not evaluated yet: draft or CI running), `ready-for-agent` (an agent takes the next step: a fix, or the merge gate), `ready-for-human` (yours to merge). `needs-info` and `wontfix` are only set by you and never overruled. It runs when a PR is opened and at the start of every `next` run.
- Conductor (`roles/sm/skills/sm/scripts/conductor.js`): the mechanical half of the SM as a script: branch, worktree, labels, commits, checking role output, next step, PR, gate. The model only dispatches the agents and handles judgment. `checks.js` runs a test command and reuses a pass until the code changes.
- Tasting (`/roles:tasting`, `roles/tasting/`): its own workflow that improves the kitchen across all projects, after Zach Lloyd's self-improving factory. When an item finishes, a script saves its shortened, masked trace, diff and token counts to `tasting/<repo>/<issue>/` in the private `claude-home`. `/roles:tasting` lets a cheap judge answer each scorer in `scorers.md` per item. After 10 items, the scorer that failed most (at least 3 times; `unsafe`, `regression` and `escaped-bug` go first, after 2) gets one fix from the sous-chef: a PR to the repo that causes it, no issue, never merged by itself, and checked for private text if that repo is public. After 10 more items it compares pass rates and proposes an undo if the fix did not help. Fixes stay under 10% of all tokens.
- Skills adapted from pstack (`roles/kitchen/skills/`): `/roles:create-verification-skill` teaches a repo to prove changes in the running app, `/roles:correct` makes a repeated mistake impossible, `/roles:eval-prompt` tests a changed role prompt blind against the old one.
- `hooks/guard.js`: PreToolUse guard (denies catastrophic commands, asks before risky git).
- `hooks/session-context.js`: SessionStart git state + the `/roles:sm` pointer.
- `hooks/statusline.js`: status line `model | ctx % | folder | branch[*]`, shared by PC and cloud (cloud installs it via setup.sh; the PC still uses its own copy until switched).
- `skills/brief/`: the `/brief` skill (uploaded to the claude.ai account, so it loads everywhere).
- `cloud/settings.json`: user-level settings for cloud sessions (the hooks above, the status line).
- `cloud/setup.sh`: cloud environment setup script. It installs all of the above into `~/.claude`.
- `cloud/doctor.sh`: read-only check of what a cloud session actually got (rules, hooks, plugins).
- `roles/`: the `roles` plugin (Scrum role harness, see issue #1). One folder per role: `agent.md` plus its reference files. This repo is also its marketplace (`.claude-plugin/marketplace.json`).
  - PC: `claude plugin marketplace add C:/Users/Kontrabastian/Documents/projects/claude-config` then `claude plugin install roles@claude-config` (a cached copy per version, not loaded in place: after a merge that changes `roles/`, the session-start warning names the two update commands, `claude plugin marketplace update claude-config && claude plugin update roles@claude-config`, then restart).
  - Elsewhere: `/plugin install roles --marketplace funtastian/claude-config`; for cloud and phone, add `funtastian/claude-config` at claude.ai/customize/plugins.
  - Unattended runs: `/ralph-loop:ralph-loop "/roles:sm next unattended" --max-iterations 6 --completion-promise "BACKLOG EMPTY"` (needs the ralph-loop plugin; set N to at least the number of items plus 2). The SM then works one item per pass and never asks. `BACKLOG EMPTY` means nothing is left to do unattended: every remaining item is done, parked `needs-you`, or blocked; a blocked bootstrap also ends the run at once. An item that needs you gets the label `needs-you` and an issue comment saying what it needs. Plans do not wait for you: the BA decides, and its decisions are on the issue and in the PR. To accept every recommendation in a park comment, add the label `approved` (comment first if you want something else); the next run picks it up. After a failure, continue with an attended `/roles:sm #<n>`. PRs merge through the merge gate (below) or stay open for you. When the backlog is empty the run ends by itself with a list of opened PRs and parked items (kept in `.git/unattended-run.md`, deleted after the summary; after a max-iterations stop, read and delete it yourself). To measure token growth per item: `node roles/sm/skills/sm/scripts/growth.js <session transcript.jsonl>`.

## How it's wired
- **PC:** `~/.claude/CLAUDE.md` contains one import line pointing at `global/CLAUDE.md` in this checkout, and `~/.claude/settings.json` runs the hooks straight from `hooks/`. Edit here, commit, push.
- **Cloud:** the claude.ai/code environment's setup script runs
  `curl -fsSL https://raw.githubusercontent.com/funtastian/claude-config/main/cloud/setup.sh | bash`
  and every new cloud session gets the latest pushed rules.

## Rule: no secrets
This repo is public. Tokens, keys and private paths go into environment variables or cloud network secrets, never here.

## Headless model caveat
`claude -p --model haiku` runs on Sonnet (seen 2026-12-05; the CLI only lists `fable`, `opus` and `sonnet` as aliases). Headless calls use the full ID, e.g. `--model claude-haiku-5-5`. The Agent tool's `model: haiku` is not affected.

## Snapshot caveat
Cloud environments cache a filesystem snapshot after the setup script runs, so later sessions reuse the old `~/.claude/CLAUDE.md`. Repos that ship `refresh-rules.js` (see `claude-home/.claude/hooks/`) re-fetch the rules at every session start and inject them only when they changed. Elsewhere, edit the setup script (e.g. bump a `# v2` comment) to force a rebuild.

## Phone → PC (Remote Control)
Use this for local-only work the cloud can't reach (pi-music, the music drive, the Pi, non-GitHub folders). Claude runs **on the PC** with the full local setup, and the phone only shows the session.

1. On the PC, in the folder to work in (e.g. `Documents\projects`):
   `claude remote-control --name pc-projects`
   It's a small server: one session is ready immediately, and the phone can open more. Press `w` to switch between same-dir and worktree mode.
2. On the phone: Claude app → Code → pick **pc-projects**, or use claude.ai/code in a browser.
3. Reattach later: `claude remote-control --continue` (within about 4 h).

Requirements: the PC stays awake and the command keeps running. Push notifications are on (`agentPushNotifEnabled`), so the phone hears when Claude needs you. Inside a running interactive session, `/remote-control` turns it on for that session only.

**Which one to use:** an idea or anything on GitHub → cloud session (PC can be off). Something only the PC has → Remote Control.
