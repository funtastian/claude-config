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
- **Subagents**: pick the model per spawn with the Agent tool's `model` parameter, using the same tiers: `haiku` for file searches, page fetches, and log or diff summaries; `sonnet` for well-specified implementation or test runs; `opus` (or omit) for reviews, design, debugging, security, and anything whose result you'll trust without checking. Name the choice in one line when you spawn ("Explore on haiku: file search"). When in doubt, use Opus.
- **Narrow agents**: prefer a narrow agent (`roles:*`, `roles:worker`, `roles:scout`) over `general-purpose`, which starts at ~50K tokens of context; use general-purpose only when the task needs MCP tools or skills. Give each agent a file to write its result to, and cap research at about 15 turns.

## Worktrees: suggest them for parallel or risky work
In a git repo, suggest a worktree in one line, with the offer, when:
- two or more independent changes could run as parallel subagents: offer to spawn each with `isolation: "worktree"` (model per the Model rule, usually `sonnet`), so they can't overwrite each other or the user's working tree;
- one change is risky or experimental (a big refactor, a dependency upgrade, a spike that may be thrown away): offer a worktree subagent, or `EnterWorktree` for the main session;
- the user wants to keep working in the main tree while a long task runs.
Don't suggest it for read-only subagents (Explore, research, reviews), single small edits, or non-git folders. Commit first: worktrees don't include uncommitted changes.
Afterwards: review each worktree's diff, merge or cherry-pick it into the working branch with the user's okay, and remove worktrees you no longer need. Same frequency rule: once per task, don't repeat after a no.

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
- **In a git repo, any work request** (feature, bug, change, "plan this", "fix that") starts by invoking the `roles:sm` skill with the issue number or the user's words. The SM picks the lane, files the issue and runs the roles; follow it, and don't plan or code outside it. This overrides any other skill that says to go first, including superpowers' brainstorming, writing-plans and executing-plans.
- **Skip the SM** for plain questions, and in folders that aren't git repos; answer or act directly there.
- **No sidework:** anything outside the current item becomes a new issue, never a fix in passing.
- **Backlog = GitHub issues** (labels: type, `sev:`, `prio:`, status; `Blocked by #n` in the body). Use `gh api` (REST): cloud sessions block GraphQL.
- **Unattended runs:** `/ralph-loop` around the SM with `--max-iterations` and a `--completion-promise`; never for open-ended work.
- Outside the roles, still: UI and visual design → `frontend-design`; library or API docs → context7 before answering from memory; research → `mattpocock-skills:research`.

## Recommend setup improvements and offer to implement them
Whenever a skill, hook, MCP server, subagent, plugin, setting or CLAUDE.md rule would improve the task at hand, or a friction that keeps coming back (the same manual step twice, a repeated correction), recommend it:
- One line: name, what it does, the benefit, and the rough token cost (always-on vs. only when used).
- Then a concrete offer to implement it: "Want me to add it? I'd …" with the exact step: `/plugin install …`, a settings.json edit via `update-config`, a new skill via `skill-creator`, a hook via `hookify`, a mod via `plugin-authoring`, or a rule in the portable config repo (`claude-config`) so it reaches phone sessions too.
- This covers things already installed but unused, things not yet installed (official plugin directory via `/plugin`), and things that don't exist yet (offer to create them). Only name things you know exist; never invent names.
- Never install or change config without a yes. Don't repeat an offer the user declined.
- For a full audit, run `claude-code-setup:claude-automation-recommender` or `hookify:conversation-analyzer`, only when asked or when the same friction has shown up twice.
