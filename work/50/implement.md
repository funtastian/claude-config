# Implement #50
## Summary
scan.js now reads `git ls-files -s -v -z` and treats an index blob as "already reported by the tree scan" only when tagged `H`. Assume-unchanged (lowercase) and skip-worktree (`S`) entries no longer hide their committed blob from the history scan.
## Behaviors
- Committed secret in an assume-unchanged file that is edited, or a skip-worktree file that is deleted, exits 1 with an `a.txt@<sha>` finding → "scanDir reports the committed blob of an assume-unchanged or skip-worktree file..." (red → green)
## Verification
node --test roles/ → 83 passed, 0 failed
## Deviations
none (plugin version not bumped, per instruction)
## Out of scope
- none
