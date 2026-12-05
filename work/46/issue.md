# #46 Lean worker/scout agents to replace general-purpose subagents (50K base context each)

**Problem.** In the 2026-12-05 backlog session, `general-purpose` subagents used about 24M input tokens over 36 runs: ~70% of all subagent tokens. Native `roles:*` agents used ~9.4M over 24 runs. Measured from the session's `subagents/*.jsonl`.

**Cause.** Every `general-purpose` run starts at **~50K tokens of context** before doing anything: the full tool list (MCP servers, the skills list) plus CLAUDE.md. Each turn re-reads that context (cache read), so a 12-turn run costs ~0.8M. Native roles start at 6–11K because they have explicit `tools:` lists and `omitClaudeMd`.
- Most of the general-purpose use came from role stand-ins dispatched while the plugin cache was stale. That is fixed now (#31, native roles).
- The remaining source is ad-hoc work: research, comparisons and one-off edits. The largest single run, "Compare overlapping skills", used 2.9M: 26 turns, with context growing to 171K.

**Change.**
1. Add a lean `roles:worker` agent (sonnet, tools Read, Grep, Glob, Bash, Edit, Write, `omitClaudeMd: true`) for ad-hoc delegated tasks. Add a `roles:scout` agent (haiku, Read, Grep, Glob, read-only) for searches and summaries.
2. Global CLAUDE.md, Model section: "Subagents: prefer a narrow agent (`roles:*`, `roles:worker`, `roles:scout`) over `general-purpose`; use general-purpose only when the task needs MCP tools or skills." Also: give each agent a file to write its result to, and cap research at about 15 turns.
3. SM skill: never dispatch `general-purpose` as a role stand-in. If a role agent is missing, stop and tell the user to update the plugin.

**Done when:**
- `node --test roles/` passes, and the structure test covers `worker` and `scout`: models, tool lists, `omitClaudeMd`.
- A trial dispatch of `roles:worker` and of `roles:scout` each starts at ≤ 15K context. Measure this with `growth.js` or the first-turn usage in the transcript.
- The global CLAUDE.md and SKILL.md lines above are in place.

