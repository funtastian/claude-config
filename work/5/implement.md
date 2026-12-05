# Implement #5
## Summary
Added the BA role (`roles/ba/agent.md`, refs `clarify.md` and `plan-template.md`), registered it in plugin.json, added attribution plus the Spec Kit MIT license, a node structure test for all agents, and rewired SM lanes M/L to start with the BA.
## Behaviors
- AC1 plugin lists ba and all agent files exist -> roles/structure.test.js (red before ba/agent.md existed, then green)
- AC2/AC3 frontmatter and size checks for every agent; BA-specific values -> structure.test.js
- AC7 THIRD_PARTY names grilling, to-spec, clarify; speckit.MIT.txt exists -> structure.test.js
- AC4/AC5 stated unambiguously in ba/agent.md step 2; behavioral check left to the SM after merge
- AC6 SM step 2 / 2b: BA -> checkpoint -> Dev -> Reviewer, numbered recommended-answer round
## Verification
node --test roles/ -> 31 pass, 0 fail
## Deviations
none (plugin version not bumped, per plan)
## Out of scope
- SM step 3 still writes `lane: S` / "Started (lane S)" for M/L items; should use the actual lane.
