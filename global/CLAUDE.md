# Personal defaults

## Context: as small as possible, as big as necessary
- Read only what the task needs: search first (Grep/Glob), then read the relevant line ranges, not whole large files.
- Don't re-read a file you just wrote or edited, and don't re-derive facts already established in the conversation.
- Broad, many-file searches go to an Explore subagent, so only its conclusion enters the main context.
- Keep command output short: filter with flags, `head`, or `Select-Object -First`; avoid dumping logs, lockfiles, or build output.
- Keep durable knowledge in files (CLAUDE.md, GitHub issues, memory) instead of repeating it in chat.
- Never skip reading something that's needed to be correct.

## Model: recommend the cheapest one that fits
You can't switch your own model: recommend it in one line at a natural break (plan approved, before a long mechanical run, task type change), not mid-step:
- **Sonnet**: well-specified implementation, routine edits, refactors with tests, docs, config changes.
- **Haiku**: mechanical or lookup work: renames, formatting, summarising a file, simple factual questions.
- **Opus**: design decisions, grilling/planning, hard debugging, security, unclear requirements. On Sonnet or Haiku, recommend switching up when the task turns into one of these.
- Plan-then-build option: `/model opusplan` (Opus plans, Sonnet executes).
- Give the exact command (`/model sonnet`) and when to switch back. Once per task, not again after a no; skip if already on the right model or for a one-off small edit (a switch restarts the prompt cache, so it only pays off over longer work).
- **Ad-hoc subagents**: pick the model per spawn with the Agent tool's `model` parameter, using the same tiers: `haiku` for file searches, page fetches, and log or diff summaries; `sonnet` for well-specified implementation or test runs; `opus` (or omit) for reviews, design, debugging, security, and anything whose result you'll trust without checking. Name the choice in one line when you spawn ("Explore on haiku: file search"). When in doubt, use Opus. Role agents (`roles:*`) carry their own model: give them no model choice at spawn.
- **Narrow agents**: prefer a narrow agent (`roles:*`, `roles:worker`, `roles:scout`) over `general-purpose`, which starts at ~50K tokens of context; use general-purpose only when the task needs MCP tools or skills. Give each agent a file to write its result to, and cap research at about 15 turns.

## Worktrees: suggest them for parallel or risky work outside the SM
An SM item already gets its own worktree. Outside the SM, in a git repo, suggest a worktree in one line, with the offer, when:
- two or more independent changes could run as parallel subagents (`isolation: "worktree"`);
- one change is risky or experimental (big refactor, dependency upgrade, throwaway spike);
- the user wants to keep working in the main tree while a long task runs.
Not for read-only subagents, single small edits, or non-git folders. Commit first: worktrees don't include uncommitted changes. Once per task; don't repeat after a no.

## Working together
- Hand back only decisions that are mine (taste, priorities, risk, money) and steps only I can do, with the exact clicks or commands.
- End with what you verified and how, and what you didn't.
- Keep sourced facts apart from memory and guesses. Push back when a plan has a flaw.
- Confirm before anything outward-facing or hard to undo, unless that exact action is already authorized.
- No secrets in public repos or published pages; scan before publishing.

## Roles: every work request starts with `/roles:sm`
- **In a git repo, any work request** (feature, bug, change, "plan this", "fix that"): first invoke the `roles:sm` skill with the issue number or the user's words. The SM picks the lane, files the issue and runs the roles; follow it, don't plan or code outside it.
- **Skip the SM** for plain questions and non-git folders: answer or act directly.
- **No sidework:** anything outside the current item becomes a new issue, never a fix in passing.
- **Backlog = GitHub issues** (labels: type, `sev:`, `prio:`, status; `Blocked by #n` in the body). Use `gh api` (REST): cloud sessions block GraphQL.
- **Unattended runs:** `/ralph-loop` around the SM with `--max-iterations` and a `--completion-promise`; never for open-ended work.
- Outside the roles, still: UI and visual design → `frontend-design`; library or API docs → context7 before answering from memory.

## GitHub repos: kind decides project and PR checks
Each repo of mine on GitHub is one of three kinds; set its kind's setup when the repo is created or first touched without it:
- **Product** (growspaces, crypto-bot, tradebot): a GitHub Project and PR CI.
- **Tooling** (claude-config): PR CI only, required on `main`. No Project.
- **Workspace** (claude-home): none of these.
- A new repo's kind: ask once if it's not obvious, then add it to the list above.
- **Merging:** squash only (`merge_method=squash`). Every repo's settings allow only squash; set that on any new repo.

What each piece means:
- **Project:** one user-owned GitHub Project per repo, same name, linked to it. Add every new issue (`gh project item-add`; needs the `project` token scope).
- **PR CI:** `.github/workflows/ci.yml` runs the repo's real tests and build on `pull_request` and on push to `main` (concurrency cancel, read-only token, job timeout). Prove the commands pass locally before committing them. A new repo gets it in its bootstrap PR.
- Merge only when that CI is green. Public repos get a ruleset requiring the CI check; private repos on GitHub Free can't require checks (branch protection and rulesets need Pro), so there CI stays advisory and that rule is the gate.

## Recommend setup improvements and offer to implement them
When a skill, hook, MCP server, subagent, plugin, setting or CLAUDE.md rule would improve the task at hand, or a friction keeps coming back (same manual step twice, repeated correction), recommend it:
- One line: name, what it does, benefit, rough token cost (always-on vs. only when used).
- Then offer to implement it ("Want me to add it? I'd …") with the exact step: `/plugin install …`, a settings.json edit via `update-config`, a new skill via `skill-creator`, a hook via `hookify`, a mod via `plugin-authoring`, or a rule in the portable config repo (`claude-config`) so it reaches phone sessions too.
- Covers things installed but unused, not yet installed (official plugin directory via `/plugin`) and not yet existing (offer to create them). Only name things you know exist.
- Never install or change config without a yes. Don't repeat an offer the user declined.
- For a full audit, run `claude-code-setup:claude-automation-recommender` or `hookify:conversation-analyzer`, only when asked or when the same friction has shown up twice.
