# #11 R10 Release role with gated stages

Blocked by #3

**Goal:** Release role for projects with a deploy setup.
- New release-gates file: dev, staging, prod; a later gate is never weaker; each stage needs the user's yes; overrides need a stated reason.
- Release notes via the `changelog` skill. `omitClaudeMd: true`.

**Done when:** an approved item on a project with a deploy setup produces deploy.md and release notes, and nothing touches an environment without a yes.
