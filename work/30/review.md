# Review #30
VERDICT: approve
## Checks
- `cd roles/sm/skills/sm/scripts && node --test` → 25 pass, 0 fail
- New tests run against BASE `next.js` (copied to scratchpad via `git show`, worktree untouched) → 3 fail as expected (case-insensitive labels, "Blocked by #3. See #11", `owner/repo#3`); the comma/and list test passes on base too (guard for the new regex, as implement.md says)
- No package.json, lint or build in this repo → n/a
## Spec
- Label matching case-insensitive in next.js → met (`next.js:9` lowercases in `names`, used by SKIP, bug/sev/prio ranking and formatIssue; test "label names match case-insensitively", red on base)
- Label matching case-insensitive in labels.js → met, pre-existing (`labels.js:24-25` lowercases both sides; existing test "missingLabels is case-insensitive like GitHub"); no change needed
- Only numbers directly after `Blocked by` count → met (`next.js:19` regex anchored at `\bblocked by:?\s+#\d+`; test "only numbers directly after Blocked by count as blockers", red on base)
- SM decision: `owner/repo#n` never a local blocker → met (regex requires `#` right after the whitespace; test "owner/repo#n is never a local blocker", red on base)
- SM decision: case-insensitive, lists like `Blocked by #5, #6 and #7` count → met (`/gi` flag; regex alternation covers `, #n`, `, and #n`, ` and #n`; test "comma and "and" separated lists…" plus existing `Blocked by #3, #9` tests)
- Version bump excluded by SM decision → not in diff, correct
- Scope → no unrequested behavior; only next.js, next.test.js and work/30 files changed
## Findings
- none
## Minor
- next.test.js:96 test name says "Blocked is skipped", but issue 3 (`Bug`, `Blocked`) would lose to issue 2 on age anyway, so the skip path isn't actually asserted. Giving issue 3 `SEV:1` would make it bite. The single `toLowerCase` in `names` covers both paths, so this doesn't block.
- next.js:19 a list that mixes forms, e.g. `Blocked by other/repo#3 and #4`, yields no local blockers because the list must start with a local `#n`. That follows the "directly after" rule, but it's worth knowing.
- next.js:47 `formatIssue` now prints lowercased type and tags (`Bug` → `bug`). Harmless and consistent, just a visible change.
## Out of scope
- none
