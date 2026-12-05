# Implement #6
## Summary
Added the Tester role (roles/tester/agent.md plus ref/coverage.md adapted from pr-test-analyzer) and wired it into the SM between Dev and Reviewer for lanes M and L. Reviewer now also reads test.md.
## Behaviors
- plugin lists tester → `plugin lists the tester agent` (red → green)
- tester frontmatter, return block, ref file → `tester frontmatter and return block` (red → green)
- SM order and reviewer reads test.md → `SM puts the tester between dev and reviewer...` (red → green)
- attribution → `third-party attribution for tester source` (red → green)
## Verification
node --test roles/ → 36 passed, 0 failed
## Deviations
none. AC5 is behavioral and checked on the next lane M item.
## Out of scope
- none
