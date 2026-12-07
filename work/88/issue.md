# #88 Guard: git obfuscation forms (block comments, partly quoted options) and push argument reach

Found while working on #86 (review round 1). All of these were already present before #86. Each needs a deliberately disguised command, so this is hardening against obfuscation, not a gap in everyday commands.

- **Block comments and escaped quotes:** a PowerShell block comment or an escaped quote hides later checkout options. `git checkout main a.js <# n #> -f` is allowed (`buildArgIndex`).
- **Partly quoted option words:** `-"f"`, `--"hard"` and bash `$'-f'` hide options in every git rule.
- **Push rules read too far:** they look ahead to the end of the line, not to the end of push's own arguments. This causes false asks, e.g. `git push origin x; tail -f log`.

Done when: the push rules use the shared argument end from #86, and the two obfuscation forms ask, or the issue records a decision not to cover them.

