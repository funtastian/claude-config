# Implement #11
## Summary
Added the Release role (prepare and gated run modes), its gates ref, SM step 10 (after merge), plugin.json entry and an AC5 fixture.
## Behaviors
- Agent registered, frontmatter and return block (AC1, AC3) → structure.test.js "plugin lists the release agent..."
- Gates ref (AC2) → "release gates define cumulative stages..."
- SM step 10 (AC4) → "SM dispatches release prepare after merge..."
## Verification
node --test roles/ → 86 passed, 0 failed
## Deviations
Release notes written to work/<n>/release-notes.md (path not fixed by the plan); format defined in ref/release-gates.md, no changelog plugin dependency. Red phase not observed separately (tests and files were added in one step). Plugin version not bumped, per instructions.
## Out of scope
- AC5 behavioral check left to SM; fixture at roles/release/fixtures/deploy-project (writes markers/<stage>.marker).
