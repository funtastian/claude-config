# Implement #95
## Summary
BA criteria are now EARS requirements ("When <trigger>, the <system> shall <response>") with a verification table (AC, input, expected output, test). Tester traces each table row to a test. Replaced the Given/When/Then wording rather than adding to it.
## Behaviors
- Plan template has EARS form and table → structure tests (prompt text, no new test)
- Tester lists and traces table rows → agent.md step 1, coverage.md trace
## Verification
node --test roles/ → 115 passed, 0 failed
## Deviations
none (no new test: prompt text only, existing structure.test.js passes)
## Out of scope
- none
## Review round 2
- Important coverage.md:9 `partial` contradicted `missing` → fixed: now "the test does not use its table row's input or expected output"
- Important tester/agent.md:21 redundant table-row clause → fixed: original step 1 restored
