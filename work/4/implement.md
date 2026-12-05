# Implement #4
## Summary
Added two dependency-free Node scripts in `roles/sm/skills/sm/scripts/`: `next.js` (picks the next issue, or prints `BACKLOG EMPTY`) and `labels.js` (creates missing standard labels). SKILL.md now runs `labels.js` before touching labels and supports `/roles:sm next`. Plugin bumped to 0.4.0.
## Behaviors
- Bugs before others; sev, then prio (missing = 3), then oldest → next.test.js ordering tests (red → green)
- Skips blocked / needs-you / in-progress, open `Blocked by`, and PRs → next.test.js skip tests
- Empty backlog prints `BACKLOG EMPTY`; output format `#n type sev prio — title` → next.test.js run/format tests
- Creates exactly the missing labels; second run creates none → labels.test.js
- SKILL.md `next` and label precondition; plugin 0.4.0 → no test (docs/config)
## Verification
cd roles/sm/skills/sm/scripts && node --test → 20 passed, 0 failed (fake gh runner, no network; real GitHub never called)
## Deviations
- Label colors are my choice (claude-config has no color list to copy).
- `gh api --paginate --slurp` needs gh >= 2.48; not verified against a real gh.
## Out of scope
- none
