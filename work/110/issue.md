# #110 Remove the usage-limit resume rule from global CLAUDE.md

Remove the "Usage limit" bullet from the Roles section of `global/CLAUDE.md`.

Why: it never worked. Across 8 sessions and ~30 limit hits (2026-12-05 to 12-09) Claude never scheduled a resume; every restart came from the user. When the limit hits, the main session's own API calls fail too, so Claude gets no turn in which to act on the rule. Claude Code's built-in `autoContinueAtUsageLimit` (on by default, v2.1.234+) is documented only for the interactive terminal CLI.

Done when: the bullet is gone from global/CLAUDE.md and `node --test` passes.

