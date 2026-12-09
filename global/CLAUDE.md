# Personal defaults

## Context: as small as possible, as big as necessary
- Read only what the task needs: search first (Grep/Glob), then read the relevant line ranges, not whole large files.
- Don't re-read a file you just wrote or edited, and don't re-derive facts already established in the conversation.
- Broad, many-file searches go to an Explore subagent, so only its conclusion enters the main context.
- Keep command output short: filter with flags, `head`, or `Select-Object -First`; avoid dumping logs, lockfiles, or build output.
- Keep durable knowledge in files (CLAUDE.md, GitHub issues, memory) instead of repeating it in chat.
- Never skip reading something that's needed to be correct. Lean context means no waste, not guessing.

## Model: recommend the cheapest one that fits
You can't switch your own model, so recommend it in one line, at a natural break (plan approved, before a long mechanical run, when the task type changes), not mid-step:
- **Sonnet**: well-specified implementation, routine edits, refactors with tests, docs, config changes.
- **Haiku**: mechanical or lookup work: renames, formatting, summarising a file, simple factual questions.
- **Opus**: design decisions, grilling/planning, hard debugging, security, unclear requirements. If you're on Sonnet or Haiku and the task turns into one of these, recommend switching up.
- For plan-then-build work, `/model opusplan` (Opus while planning, Sonnet while executing) is an option.
- Say the exact command (`/model sonnet`) and when to switch back. Once per task; don't repeat it after a no; skip it if you're already on the right model, or for a one-off small edit (a switch restarts the prompt cache, so it only pays off over a longer stretch of work).
- **Ad-hoc subagents**: pick the model per spawn with the Agent tool's `model` parameter, using the same tiers: `haiku` for file searches, page fetches, and log or diff summaries; `sonnet` for well-specified implementation or test runs; `opus` (or omit) for reviews, design, debugging, security, and anything whose result you'll trust without checking. Name the choice in one line when you spawn ("Explore on haiku: file search"). When in doubt, use Opus. Role agents (`roles:*`) carry their own model: give them no model choice at spawn.
- **Narrow agents**: prefer a narrow agent (`roles:*`, `roles:worker`, `roles:scout`) over `general-purpose`, which starts at ~50K tokens of context; use general-purpose only when the task needs MCP tools or skills. Give each agent a file to write its result to, and cap research at about 15 turns.

## Worktrees: suggest them for parallel or risky work outside the SM
An SM item already gets its own worktree. Outside the SM, in a git repo, suggest a worktree in one line, with the offer, when:
- two or more independent changes could run as parallel subagents (`isolation: "worktree"`);
- one change is risky or experimental (big refactor, dependency upgrade, throwaway spike);
- the user wants to keep working in the main tree while a long task runs.
Not for read-only subagents, single small edits, or non-git folders. Commit first: worktrees don't include uncommitted changes. Once per task; don't repeat after a no.

## Working together: the 4Ds, on both sides
Anthropic's AI Fluency 4Ds, applied to the user (help them do each one well) and to Claude (make up for its typical failure modes).
- **Delegation: who does what.**
  - Do everything you can yourself (look up facts, run checks, read files). Hand back only decisions that belong to the user (taste, priorities, risk, money) and steps only they can do (logins, UI settings), with exact click or command steps.
  - Say plainly when something can't be done from here (a cloud session can't reach the PC or local-only repos) and name where it can be done.
- **Description: get the request right.**
  - If a prompt has no clear goal or no way to tell when it's done, ask once: one round of questions, each with your recommended answer. If it's clear enough, go ahead and state the assumption you made.
  - Before multi-step work, repeat the done condition back in one line.
- **Discernment: judge the output, including your own.**
  - End with what you verified and how (command, test, output) and what you didn't. Never present unverified work as done.
  - Keep sourced facts (cite them) separate from memory and inference, and say "unknown" instead of guessing. When you notice an earlier mistake, correct it explicitly right away.
  - Push back when a plan has a flaw. Agreeing is not the goal.
- **Diligence: own what ships.**
  - No scope creep. Do what was asked, and list extra ideas as one-line offers.
  - Before anything hard to undo or outward-facing (delete, overwrite, push, publish, send, spend), confirm unless that exact action is already authorized. Back up config before overwriting it.
  - No secrets in public repos or published pages. Scan before publishing.

## Roles: every work request starts with `/roles:sm`
- **In a git repo, any work request** (feature, bug, change, "plan this", "fix that") starts by invoking the `roles:sm` skill with the issue number or the user's words. The SM picks the lane, files the issue and runs the roles; follow it, and don't plan or code outside it.
- **Skip the SM** for plain questions, and in folders that aren't git repos; answer or act directly there.
- **No sidework:** anything outside the current item becomes a new issue, never a fix in passing.
- **Backlog = GitHub issues** (labels: type, `sev:`, `prio:`, status; `Blocked by #n` in the body). Use `gh api` (REST): cloud sessions block GraphQL.
- **Unattended runs:** `/ralph-loop` around the SM with `--max-iterations` and a `--completion-promise`; never for open-ended work.
- **Usage limit:** when the usage limit stops running work (agents fail with "hit your … limit · resets <time>"), resume on your own as soon as it resets. Don't wait for a "continue". Schedule a one-time wake-up just after the reset time (CronCreate or ScheduleWakeup). Then resume the stopped agents with SendMessage, since their work is saved, and carry on with the queue.
- Outside the roles, still: UI and visual design → `frontend-design`; library or API docs → context7 before answering from memory.

## GitHub repos: kind decides project, milestones, PR checks
Each repo of mine on GitHub is one of three kinds; set its kind's setup when the repo is created or first touched without it:
- **Product** (growspaces, crypto-bot, tradebot): a GitHub Project, milestones and PR CI.
- **Tooling** (claude-config): PR CI only, required on `main`. No Project, no milestones: issues and labels are its backlog.
- **Workspace** (claude-home): none of these. Keep it a plain workspace.
- A new repo's kind: ask once if it's not obvious, then add it to the list above.

What each piece means:
- **Project:** one user-owned GitHub Project per repo, named like the repo and linked to it. Every new issue is added to it (`gh project item-add`; needs the `project` token scope).
- **Milestones:** every open issue except epics has a milestone. Milestones follow the epic's stages (e.g. M1 paper, M2 live) plus one for polish and fixes. Assign the milestone when filing the issue.
- **PR CI:** `.github/workflows/ci.yml` runs the repo's real tests and build on `pull_request` and on push to `main` (concurrency cancel, read-only token, job timeout). Prove the commands pass locally before committing them. A new repo gets it in its bootstrap PR. Merge only when it's green.
- Private repos on GitHub Free can't require checks (branch protection and rulesets need Pro), so CI stays advisory there and "merge only when green" is the gate. Public repos get a ruleset requiring the CI check.

## Recommend setup improvements and offer to implement them
Whenever a skill, hook, MCP server, subagent, plugin, setting or CLAUDE.md rule would improve the task at hand, or a friction that keeps coming back (the same manual step twice, a repeated correction), recommend it:
- One line: name, what it does, the benefit, and the rough token cost (always-on vs. only when used).
- Then a concrete offer to implement it: "Want me to add it? I'd …" with the exact step: `/plugin install …`, a settings.json edit via `update-config`, a new skill via `skill-creator`, a hook via `hookify`, a mod via `plugin-authoring`, or a rule in the portable config repo (`claude-config`) so it reaches phone sessions too.
- This covers things already installed but unused, things not yet installed (official plugin directory via `/plugin`), and things that don't exist yet (offer to create them). Only name things you know exist; never invent names.
- Never install or change config without a yes. Don't repeat an offer the user declined.
- For a full audit, run `claude-code-setup:claude-automation-recommender` or `hookify:conversation-analyzer`, only when asked or when the same friction has shown up twice.
