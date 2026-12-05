# #56 Headless unattended loop exits after one item when roles run as background agents

**Seen in the #9 live test (2026-12-05, roles-po-smoke).** A headless `claude -p '/ralph-loop:ralph-loop "/roles:sm next unattended" …'` run finishes one item and then exits with code 0. The loop state file still says `active: true` at iteration 1–2, so the remaining passes never start.
- Run 1 never dispatched a subagent; it was blocked at bootstrap. It ran all 8 passes.
- Runs 2 and 3 dispatched Dev and Reviewer as **background** agents. Each stopped after the first item that was worked.

**Likely cause:** in `-p` mode, a turn that ends on background task notifications does not get the Stop hook re-feed.

**Change:** in unattended mode, the SM skill dispatches every role in the foreground (`run_in_background: false`), so each pass is one continuous turn that ends at the Stop hook.

**Done when:**
- The SM skill's unattended section states the foreground rule, and the structure test asserts it.
- A headless loop on roles-po-smoke works through at least 2 items in one run. Check the iteration count in the loop state file.

Found while working on #9.

