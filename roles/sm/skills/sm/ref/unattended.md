# Unattended runs
Nobody answers: never ask, never wait, never merge except through the merge gate (step 4). `C`, `R` and step numbers are those of SKILL.md.
- **Run file**: `$(git rev-parse --git-common-dir)/unattended-run.md` (inside `.git`: shared by all worktrees, never tracked). A pass that finds it last modified more than 24 h ago deletes it first, so a run lists only its own PRs and parks.
- **Park** an item: `conductor.js park <WT> <what the user must do>` sets `needs-you`, comments, pushes the item branch so another machine can resume it, and adds the run file line. Then end the pass; the next one picks another item (`next` skips `needs-you`). An item without a worktree yet: label and comment it yourself and append `#<n> <reason>` to the run file.
- **Foreground only**: dispatch every role with `run_in_background: false` and wait for it.
- **Stay in the repo root**: never `cd` into a worktree; use `git -C <WT>` and absolute paths. The loop's Stop hook finds `.claude/ralph-loop.local.md` relative to the working directory, so a pass that ends inside a worktree ends the whole loop. If the working directory changed, `cd` back to the repo root before the pass ends.
- One item per pass. Add `--unattended` to `conductor.js start`; it then keeps the run file itself.
- When `next` prints `BACKLOG EMPTY`: first read the run file and delete it (tool calls), then print the **end-of-run summary** followed by `<promise>BACKLOG EMPTY</promise>` as the very last text of the pass: no tool call and no text after it (the stop hook reads only the last text block). If the file is missing, all lists are `none`.
  ```
  Merged:
  - #<n> <PR url>
  Opened PRs (still open, merge them yourself):
  - #<n> <PR url> <hold reasons>
  Parked, needs you:
  - #<n> <reason>
  ```
- Hitting the loop's max-iterations just stops it: items never reached keep their labels, and the user reads the run file (tell them its path) and deletes it.

## Blocked bootstrap
Step 0, `STATUS: blocked` with FINDINGS: there is no item yet, so do not park or label anything. Append `bootstrap: <FINDINGS>` to the run file, then end the run as for `BACKLOG EMPTY` above, but with one more line after the promise, as the last line: `blocked at bootstrap: <reason>, needs you`; notably "first push needs the user's yes" or "migration commit not pushed".
