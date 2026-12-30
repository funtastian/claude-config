# Implement #128
## Summary
The `description` values of the SM skill and the Explorer agent are now single-quoted YAML, and a structure test rejects unquoted or badly quoted frontmatter values containing ` #` or `: ` under `roles/` and `skills/`.
Confirmed cause (PyYAML 6.0.3 on the old files): the SM description parsed as ending at `says "work on` (` #` starts a comment); the Explorer one raised ScannerError (`: `). Both now parse to the full text.
Hypotheses: (1) unquoted ` #` is read as a comment (confirmed); (2) the sync step truncates at a length limit (ruled out: the cut matches the YAML parse exactly); (3) the sync step mishandles the inner double quotes (ruled out: same reason).
## Behaviors
- Unquoted frontmatter value with ` #` or `: ` fails the suite → `frontmatter values with " #" or ": " are quoted, so YAML keeps the whole value (#128)` (red → green)
## Verification
`node --test` (via checks.js) → 2132 passed, 0 failed
`git grep` for merge-conflict markers (the other CI step) → none
Not verified: the synced copy in a new cloud session.
## Deviations
none
## Out of scope
- none
