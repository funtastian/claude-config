# #31 PC roles plugin is a cached copy, not loaded in place

The README says the PC install of `roles` "loads in place, so edits apply after `/reload-plugins`". It doesn't: `claude plugin install roles@claude-config` copies the plugin into `~/.claude/plugins/cache/claude-config/roles/<version>/`. On 2026-12-05 the PC still ran 0.1.0 (with `roles:hello` and the old SM text) after 0.4.0 was merged.

Workaround used: `claude plugin marketplace update claude-config` then `claude plugin update roles@claude-config`, then restart.

**Done when:** the README states the real behavior, and merged role changes reach the PC without a manual step (for example the SM runs the two update commands after a merge that touches `roles/`, or a SessionStart check warns when the cached version is older than `roles/.claude-plugin/plugin.json`).

Found while working on the backlog run after #4.

