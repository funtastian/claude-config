# Implement #67
## Summary
Added one short shared standard `roles/ref/lean.md` (128 words) and a pointer plus one concrete lean step in six role agents (BA, Explorer, Architect, Dev, Tester, Reviewer). Reviewer gets a Lean axis in review.md; Explorer gets a `## Reuse` section in explore.md.
## Behaviors
- Shared standard exists, <1500 words, four sections, scope guard, 2-4x headroom clause → "lean standard is one short file..." (red → green)
- Each of the 6 lean agents points to `${CLAUDE_PLUGIN_ROOT}/ref/lean.md` without copying sections → "<role> points to the lean standard..." (red → green)
- Per-role lean steps (BA states/number criteria, Explorer reuse list + `## Reuse` section, Architect reuse + numbers, Dev reuse/dead code, Tester measured tests, Reviewer Lean axis, Minor max 5 total) → "lean steps of BA, ..." (red → green)
## Verification
node --test roles/ → 115 passed, 0 failed
Per-agent growth vs BASE stays under 600 chars; no size limit raised.
## Deviations
- AC3: user dropped senior framing, 2026-12-06. Agents only get the pointer.
- AC3 narrowed (user, 2026-12-06): "every role's agent file points to lean.md" now covers the six roles with a lean step. PO and Release pointers removed (no behavior); they are not in `leanRoles`.
- lean.md is much shorter than the 1,500-word cap (per user instruction).
## Review round 2
- [Important] PO/Release pointers → fixed: removed, leanRoles narrowed, deviation recorded.
- [Important] Explorer no slot for reuse list → fixed: `## Reuse` section in template, 3b folded into step 3.
- Minor: ba test `/criterion with a number/i` → fixed; stale comment → fixed; "3b." in Tester/Explorer → fixed (merged); Architect parenthetical → fixed (path moved to end of sentence, kept because Architect needs its AC3 pointer).
## Out of scope
- none
