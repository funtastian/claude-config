# Implement #67
## Summary
Added one short shared standard `roles/ref/lean.md` (128 words) and a pointer plus one concrete lean step in each of the eight role agents (BA, Explorer, Architect, Dev, Tester, Reviewer; PO and Release pointer only). Reviewer gets a Lean axis in review.md.
## Behaviors
- Shared standard exists, <1500 words, four sections, scope guard, 2-4x headroom clause → "lean standard is one short file..." (red → green)
- Each of 8 agents points to `${CLAUDE_PLUGIN_ROOT}/ref/lean.md` without copying sections → "<role> points to the lean standard..." (red → green)
- Per-role lean steps (BA states/number criteria, Explorer reuse list, Architect reuse + numbers, Dev reuse/dead code, Tester measured tests, Reviewer Lean axis, Minor max 5 total) → "lean steps of BA, ..." (red → green)
## Verification
node --test roles/ → 117 passed, 0 failed
Per-agent growth in chars vs BASE: ba 246, explorer 139, architect 150, dev 191, tester 226, reviewer 87, po 52, release 52 (all under 600). No size limit raised; architect combined size stays under 9432.
## Deviations
- AC3: user dropped senior framing, 2026-12-06. Agents only get the pointer; no "senior" wording and no test for it.
- Per user instruction, lean.md is much shorter than the 1,500-word cap (128 words).
## Out of scope
- none
