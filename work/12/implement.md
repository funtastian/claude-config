# Implement #12
## Summary
Added a per-lane, per-role token budget table in `roles/README.md`, a Token log section in the SM skill (log tokens per dispatch, flag OVER BUDGET, name the role in the report), and trimmed the Architect's files (agent.md template duplicate, ref/design.md overlap): 9432 -> 8967 characters. No version bump (per SM answer).
## Behaviors
- Budget table with blocks S, M, L, budgets, dispatch counts, bases (AC1-AC4) -> docs; checked by reading against SKILL.md limits and measured figures (no test; markdown)
- SM logs role, round, tokens after each dispatch and flags OVER BUDGET (AC5, AC6) -> SKILL.md "Token log" section; existing structure tests still pass
- Architect trimmed, inputs/modes/sections/return lines unchanged (AC7, AC8) -> `wc -c` 9432 -> 8967; structure.test.js architect tests green
## Verification
`cd <WT> && node --test` -> 69 tests, 68 pass, 0 fail, 1 skipped (pre-existing)
## Deviations
No red test written: the change is documentation and prompt text; the existing structure tests guard the Architect. Budgets use SM-supplied figures (BA 23-40K, Dev lane L 96K) beyond the plan's list.
## Review round 2
- Important (SKILL.md:40 path) -> fixed: now `<this skill's base directory>/../../../README.md`; test updated
- Minor stand-in in native list -> fixed, moved to line 9
- Minor lane S basis -> fixed ("lane S and M")
- Minor lane L Reviewer item -> fixed (#18)
- Minor 9432 cap -> fixed: test renamed as a deliberate budget
- Minor Dev blocked limit -> fixed: README states it is an assumption
## Out of scope
- AC9 (rerun) can only be checked after merge.
- Architect's 143K probably comes from reading code under work, not its own files; trim saves little.
