# Review #46
VERDICT: approve
## Checks
- `node --test roles/` → 61 tests, 61 pass, 0 fail (includes the 4 new tests: worker frontmatter, scout frontmatter, worker and scout are listed and under 3,000 chars, SM skill forbids general-purpose stand-ins)
- `git status --short` → clean worktree
- No lint or build step in this repo.
## Spec
- 1. `roles:worker` (sonnet; Read, Grep, Glob, Bash, Edit, Write; `omitClaudeMd: true`) → met (roles/worker/agent.md:1-7; listed in roles/.claude-plugin/plugin.json:6; tested in roles/structure.test.js:194-200)
- 1. `roles:scout` (haiku; Read, Grep, Glob; read-only) → met (roles/scout/agent.md:1-7, no Write/Edit/Bash; also `omitClaudeMd: true`, which fits the "lean" goal; listed in plugin.json; tested at structure.test.js:202-208)
- 2. Global CLAUDE.md, Model section: prefer narrow agents (`roles:*`, `roles:worker`, `roles:scout`) over `general-purpose`, general-purpose only for MCP tools or skills; give each agent a result file; cap research at ~15 turns → met (global/CLAUDE.md:19, as a "Narrow agents" bullet next to "Subagents"; wording matches the spec in substance)
- 3. SM skill: never dispatch `general-purpose` as a role stand-in; if a role agent is missing, stop and tell the user to update the plugin → met (roles/sm/skills/sm/SKILL.md:39-40; tested at structure.test.js:217-220). No other place in SKILL.md offers a general-purpose fallback (grep).
- Done when: `node --test roles/` passes and covers worker/scout models, tools, omitClaudeMd → met (see Checks)
- Done when: trial dispatch of `roles:worker` and `roles:scout` each starts at ≤ 15K context → not verifiable in the worktree: the PC plugin is a cached copy per version (README.md:16), so the agents only exist after merge, version bump and `claude plugin update`. implement.md defers it to the SM after merge. The SM must run and record this measurement before closing #46.
- Done when: CLAUDE.md and SKILL.md lines in place → met
- Scope: no unrequested behaviour. Plugin version not bumped in the branch, which matches SKILL.md:128 (the SM bumps it before pushing).
## Findings
- none
## Minor
- global/CLAUDE.md:19 "Give each agent a file to write its result to" does not fit `roles:scout`, which has no Write tool and returns `FILE: none` (roles/scout/agent.md:13,22). The tension comes from the spec itself; a "(scout: reply only)" aside would remove it.
- roles/structure.test.js:217-220 asserts only the first sentence of the dispatch rule; the "stop and tell the user to update the plugin" part is not tested.
## Out of scope
- none
