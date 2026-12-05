# Implement #12
## Summary
Added a per-lane, per-role token budget table in `roles/README.md`, a Token log section in the SM skill (log tokens per dispatch, flag OVER BUDGET, name the role in the report), and trimmed the Architect's files (agent.md template duplicate, ref/design.md overlap): 9432 -> 8967 characters. No version bump (per SM answer).
## Behaviors
- Budget table with blocks S, M, L, budgets, dispatch counts, bases (AC1-AC4) -> docs; checked by reading against SKILL.md limits and measured figures (no test; markdown)
- SM logs role, round, tokens after each dispatch and flags OVER BUDGET (AC5, AC6) -> SKILL.md "Token log" section; existing structure tests still pass
- Architect trimmed, inputs/modes/sections/return lines unchanged (AC7, AC8) -> `wc -c` 9432 -> 8967; structure.test.js architect tests green
## Verification
`cd <WT> && node --test` -> 52 passed, 0 failed
## Deviations
No red test written: the change is documentation and prompt text; the existing structure tests guard the Architect. Budgets use SM-supplied figures (BA 23-40K, Dev lane L 96K) beyond the plan's list.
## Out of scope
- AC9 (rerun) can only be checked after merge.
- Architect's 143K probably comes from reading code under work, not its own files; trim saves little.
