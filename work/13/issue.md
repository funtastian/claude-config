# #13 R12 Remove what the roles replace

Blocked by #5, #6, #7, #8

**Goal:** remove what the roles replace. Approved during design. Do this only after the roles that replace each piece work.
- User steps on claude.ai: turn off the superpowers, mattpocock-skills and pr-review-toolkit plugins, and the backlog-planner skill.
- In this repo:
  - remove the ExitPlanMode prompt hook from settings
  - remove the backlog line from `hooks/session-context.js`
  - in `global/CLAUDE.md`, replace "Planning" and "Preferred workflows" with a short "Roles" section, trim "Worktrees" and the subagent part of "Model", and drop the `/goal` rule
- Delete the explore-plan-code-commit memory.

**Done when:** `/context` on a fresh session shows no superpowers or Matt Pocock skills, and `/sm` still runs lanes S, M and L.
