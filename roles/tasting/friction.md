# Friction

What cost time without making the result better. A script adds these lines up over many items, and the worst repeat gets fixed. In your phase file:

```
## Friction
- <type> (<small|medium|large>): <what happened, one line, with the file or command>
```

- **small**: one extra call. **medium**: a whole search or check done for nothing. **large**: an extra round, or work stopped.
- Only what really happened in this item, at most 3 lines. None is normal: omit the section. Never ask the user about it, never fix it here.
- Round 2: keep the lines from round 1. No secrets and no personal data.

Types for mistakes in the change. The Reviewer adds one line, **large**, for every Critical or Important finding, on top of the 3; the Tester one for every failing criterion:
- `missing-test`: behavior with no test, or a test that cannot fail.
- `spec-gap`: a criterion not met, or met wrongly.
- `regression`: existing behavior broke.
- `unsafe`: security, data loss, or an error swallowed.

Types for wasted work:
- `blocker`: something missing or undecided stopped the work.
- `redundant-test`: a test proves only what another one already proves.
- `repeated-work`: the same search, check or fix was done again, by you or another role.
- `needless-step`: a step, section or check that nobody used.
- `missing-context`: you had to hunt for something the repo or the issue should say.
- `wrong-assumption`: a plan, design or issue was wrong and had to be corrected.
- `scope-creep`: something was built that nobody asked for.
- `bloat`: more code, comments or docs than the task needed.
- `tool-failure`: a command, permission or environment failed for a reason outside the code.
- `flaky-check`: a test or CI run changed its result without a code change.
- `escaped-bug`: a bug that an earlier, finished item let through.
- `noise-issue`: an issue that was a duplicate, already fixed or not worth doing.
