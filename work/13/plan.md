# Plan #13: R12 Remove what the roles replace

## Goal
The roles (SM, BA, Explorer, Architect, Dev, Tester, Reviewer) now cover planning, backlog and review work that older plugins, skills, hooks, rules and a memory used to do. Those leftovers still cost context and can pull a session away from the SM. The outcome: a fresh session loads only what is still used, the global rules describe the roles instead of the old workflow, and `/roles:sm` keeps working in all three lanes.

## Scope
- The ExitPlanMode plan check ("plan must be a lean backlog") is gone from the cloud settings and from the PC's user settings; every other hook and setting stays.
- The session-start context no longer reports the next BACKLOG.md item; the git state, the "Work requests → /roles:sm" pointer and the plugin-update warnings stay.
- The global rules: a "Roles" section and no "Planning", "Preferred workflows" or `/goal` rule (already true today, must stay true).
- The global rules no longer point at the plugins being turned off (superpowers, mattpocock-skills).
- "Worktrees" in the global rules is trimmed to when to suggest a worktree for parallel or risky work outside the SM; what the SM does per item is dropped.
- The subagent part of "Model" in the global rules keeps the haiku/sonnet/opus tiers for ad-hoc subagents and says role agents carry their own model.
- The explore-plan-code-commit memory and its MEMORY.md entry are deleted.
- The repo's file overview no longer describes the removed backlog line and plan check.
- Existing automated tests keep passing.
- User steps on claude.ai: superpowers, mattpocock-skills and pr-review-toolkit plugins and the backlog-planner skill turned off, then the `/context` check on a fresh session.
- `/roles:sm` still runs lanes S, M and L after all of the above.

## Out of scope
- The `/brief` skill's own wording (it still mentions `backlog-planner`, grilling and `/goal`); not part of this issue.
- Attribution and license entries for the adapted third-party material inside the roles plugin; they stay as they are.
- Any other change to the session-start hook, the guard, the prompt check or the status line.
- Any change to the roles themselves.

## User stories
1. As the user, I want a fresh session to load only the skills and plugins I still use, so that context is not spent on replaced tooling.
2. As the user, I want the global rules and session-start context to describe the roles workflow only, so that Claude does not follow an outdated planning or backlog flow.
3. As the user, I want `/roles:sm` to keep working after the cleanup, so that removing the old tooling breaks nothing.

## Acceptance criteria
- **AC1** Given the cloud settings in the repo and the PC's user settings, when each is opened, then neither contains an ExitPlanMode hook entry, both are still valid JSON, every other hook entry, the status line and the worktree setting are unchanged from before, a backup of the PC settings from before the edit exists next to it, and the repo's file overview no longer mentions the "ExitPlanMode backlog check".
- **AC2** Given a git repo whose BACKLOG.md has at least one open `- [ ]` item, when the session-start hook runs there, then its output contains no line starting with "Backlog:", still contains the "Git: branch ..." line and the "Work requests → /roles:sm" line, and the repo's file overview describes the hook without "next BACKLOG item".
- **AC3** Given the global rules, when their headings and text are listed, then there is a "Roles" section, there is no "Planning" or "Preferred workflows" heading, and the text `/goal` does not occur.
- **AC4** Given the global rules, when searched for `superpowers` and `mattpocock-skills`, then neither occurs.
- **AC5** Given the "Worktrees" section of the global rules, when read, then it still says when to suggest a worktree (two or more independent parallel changes, a risky or experimental change, keeping the main tree free during a long task), it says it applies outside the SM (an SM item already gets its own worktree), it no longer holds steps the SM does per item (creating the item's worktree, merging it, removing finished worktrees), and the section has fewer lines than today's 7 (heading included).
- **AC6** Given the "Model" section of the global rules, when its subagent part is read, then it still names the haiku, sonnet and opus tiers with their uses for ad-hoc subagents, and it states that role agents use their own model and get no model choice at spawn.
- **AC7** Given the PC's memory folder for the projects folder, when it is listed and MEMORY.md is read, then explore-plan-code-commit.md does not exist, MEMORY.md has no line referring to it, and every other MEMORY.md line is unchanged.
- **AC8** Given the changed repo, when the full test suite runs (including the session-start hook tests and the roles structure tests), then every test passes.
- **AC9** Given the user has turned off the superpowers, mattpocock-skills and pr-review-toolkit plugins and the backlog-planner skill on claude.ai, when `/context` is run in a fresh session, then it lists no superpowers, Matt Pocock (mattpocock-skills), pr-review-toolkit or backlog-planner skill or agent.
- **AC10** Given the state after AC1 to AC9, when `/roles:sm` runs one item in each of lanes S, M and L in a fresh session, then each item reaches its lane's end with an open PR linked on the issue, and no step reports a missing skill, agent or plugin.

## Assumptions
- The research pointer in the Roles section (`mattpocock-skills:research`) is dropped without a replacement, and the sentence that the SM overrides superpowers' brainstorming, writing-plans and executing-plans is dropped, since those plugins are off. Overrule if you want a replacement research skill named.
- Merging and removing ad-hoc worktrees is no longer spelled out in "Worktrees": the SM's housekeeping removes worktrees whose PR is merged or closed. Overrule if ad-hoc (non-SM) worktrees should keep the review-merge-remove line.
- The PC settings edit, the memory deletion and their backup happen outside the repo (done by the SM); AC1 and AC7 are checked on the PC.
- AC9 and AC10 are user-side checks: the item ends `needs-you` with exact click steps for the claude.ai changes and the `/context` check. AC10 may be met by the next real backlog items in each lane rather than throwaway items.
- If AC10 shows a break in a lane, the fix is a new issue, not part of this item.

## Answers
- Current state -> global rules already have "Roles" and no "Planning"/"Preferred workflows"; ExitPlanMode hook is in the repo's cloud settings and the PC's user settings (SM edits the PC one with a backup); the backlog line is the BACKLOG.md part of the session-start hook.
- Memory -> delete explore-plan-code-commit.md and its MEMORY.md line (SM does this, outside the repo).
- claude.ai steps and `/context` check -> the user's; item ends `needs-you` with exact click steps in the issue comment.
- Worktrees -> keep when to suggest a worktree for parallel or risky work outside the SM; drop what the SM does per item.
- Model -> keep tiers for ad-hoc subagents; roles carry their own model.
- Nothing may break -> session-start hook tests and roles structure tests must pass.
