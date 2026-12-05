# Implement #7
## Summary
Added the Explorer (haiku) and Architect (opus) role agents with two Architect ref files, registered them in plugin.json, added THIRD_PARTY rows, and replaced the lane L bridge in the SM skill with BA → checkpoint → Explorer → Architect → Dev → Tester → Reviewer (steps 2c, 2d, one handback to BA).
## Behaviors
- AC1 plugin lists both agents → "plugin lists the explorer and architect agents" (red → green)
- AC2 models and tools → "explorer frontmatter", "architect frontmatter, template and return block" (red → green)
- AC3 design.md template and return block → same architect test (red → green)
- AC4 SM lane order, no "bridge" → "SM lane L runs Explorer and Architect..." (red → green)
- Attribution → "third-party attribution for architect sources" (red → green)
## Verification
node --test roles/ → 43 passed, 0 failed (red first: 5 failed). SKILL.md 9,562 chars (about 2.4K tokens); ref files 490 and 428 words.
## Deviations
none. dev/agent.md already reads design.md; unchanged. AC5 is behavioral, checked by the SM after merge. Plugin version not bumped.
## Review round 2
- Important (handback round trip): fixed per SM answers: BA `MODE: revise` + `CONFLICT`, keeps Answers, writes `## Revisions`, outside the two-dispatch limit; Architect re-run takes no ANSWERS and reads the revised plan; second handback → needs-you; structure test added.
- Minor (git status -C/status.md, n/m rule, Assumptions in template, 2c only if scope changed, design.md in PR body): fixed.

## Out of scope
- SM step 3's status.md template still says `lane: S` for every lane; harmless, not touched.
