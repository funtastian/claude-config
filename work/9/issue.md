# #9 R8 Unattended runs: ralph-loop over /sm next

Blocked by #4

**Goal:** run many items unattended.
- `/ralph-loop "/sm next" --max-iterations N --completion-promise "BACKLOG EMPTY"`.
- Items that need the user get `needs-you` and are skipped. Merges are batched for the user at the end.
- Measure main-session growth per item; if it grows notably, file a follow-up for a fresh-session loop script.

**Done when:** a 3-item run finishes, a deliberately ambiguous item ends as `needs-you`, and the token growth per item is noted here.
