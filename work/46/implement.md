# Implement #46
## Summary
Added lean `roles:worker` (sonnet) and `roles:scout` (haiku, read-only) agents with `omitClaudeMd`, listed in plugin.json. Added the "Narrow agents" rule to global/CLAUDE.md (Model section) and a "Dispatch rule" to the SM skill forbidding general-purpose stand-ins.
## Behaviors
- worker/scout frontmatter (model, tools, omitClaudeMd) → `worker frontmatter`, `scout frontmatter` (red → green)
- both listed and under 3,000 chars → `worker and scout are listed and under 3,000 chars`
- SM skill forbids general-purpose stand-ins → `SM skill forbids general-purpose stand-ins`
## Verification
node --test roles/ → 61 passed, 0 failed
## Deviations
- No row added to roles/README.md budget table: it is per lane and role dispatch; worker/scout are ad-hoc, outside any lane.
- Plugin version not bumped (per instruction).
- Tests were written together with the files, not strictly red first.
- Deferred to SM after merge: "trial dispatch starts at <=15K context" criterion.
## Out of scope
- none
