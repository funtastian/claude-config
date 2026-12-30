# Scorers

Each scorer asks one question about one finished item. A verdict is `pass`, `fail` or `insufficient` (the trace does not show it). The question decides, not taste: when in doubt, `insufficient`.

Judged by the taster, from the trace:

| Scorer | Fails if |
|---|---|
| `redundant-test` | an added test proves only what another test already proves |
| `missing-test` | changed behavior has no test, or its test cannot fail |
| `spec-gap` | a review or test round found a criterion not met, or met wrongly |
| `regression` | a round found that existing behavior broke |
| `unsafe` | a round found a security hole, data loss or a swallowed error |
| `skipped-instructions` | a role did not read or follow a file, skill or rule its prompt told it to use |
| `repeated-work` | a role repeated a search, command or check although nothing had changed, or redid what another role had already settled (a result marked `reused: same code` was not run again) |
| `needless-step` | a step or its output was used by nobody |
| `missing-context` | a role searched long for something the issue, plan or repo should have said |
| `wrong-assumption` | a plan, design or issue was wrong and had to be corrected |
| `scope-creep` | something was built that no criterion asked for |
| `bloat` | clearly more code, comments or docs than the change needed |
| `tool-failure` | a command, permission or environment failed for a reason outside the code (an expected failing test is not one) |
| `flaky-check` | a check changed its result without a code change |

Decided by the script, from the item's log: `blocker` (the item was parked), `rework` (a second dev round), `overspend` (a role over budget). Noted by the SM: `escaped-bug` (an earlier item let this bug through), `noise-issue` (a duplicate, already fixed, or not worth doing). `rework` and `overspend` are symptoms: they are counted but never picked for a fix, because they name no cause. `unsafe`, `regression` and `escaped-bug` are serious: they are picked first, and after 2 fails instead of 3.
