# Review #9
VERDICT: changes-requested
## Checks
- `node --test roles` → 49 pass, 0 fail
- lint / build → none in project
- `git -C <main checkout> check-ignore -v work/unattended-run.md` → not ignored (only `.claude/worktrees/` is ignored, via the global git ignore file); `work/` is a tracked folder on main (`work/15`, `work/17`, ...)
- ralph-loop `hooks/stop-hook.sh:128-137` → the loop ends only when the last output's `<promise>` text equals the promise
- `next.js` main → on a gh error it prints to stderr and exits 1, never `BACKLOG EMPTY`
- growth.js matcher run against an existing SM session transcript (`~/.claude/projects/C--Users-Kontrabastian-Documents-projects/77d4eb97-....jsonl`) → 4 user entries contain `/roles:sm`: 2 `<task-notification>`s, 1 compaction summary, 1 `isMeta` "(Re-invocation of /roles:sm ...)". None of them is an item start
## Spec
- Unattended loop command `/ralph-loop:ralph-loop "/roles:sm next unattended" --max-iterations N --completion-promise "BACKLOG EMPTY"` → met (README.md:18, SKILL.md:26)
- Promise printed only when next.js says BACKLOG EMPTY → met (SKILL.md:29 is the only place that emits it. next.js cannot print BACKLOG EMPTY on an error)
- AC1, AC2, AC5–AC9 (live run) → not checked here. The SM checks them after merge (see SM notes). The AC5 format is pinned in SKILL.md:30-35
- AC3 every ask point states its unattended outcome → met for all 9 Scope points (SKILL.md:100-102, 111-112, 122-123, 128, 137; structure.test.js)
- AC4 attended asks unchanged → met (the original ask/wait text is kept. Unattended text is only added)
- AC5 end-of-run list holds only this run's PRs, all still open → wrong: the run file is never cleared, so a later run lists earlier runs' PRs and parks (see Findings)
- AC8 tool for input tokens per item → wrong: growth.js counts entries that are not item starts (see Findings)
- AC10 README: start command, needs-you, merges are the user's → met (README.md:18)
- Merges stay with the user / never merge → met (SKILL.md:26, 125)
- No unrequested scope → met (the plugin version bump is left out on purpose. The SM does it at step 6)
## Findings
- [Important] roles/sm/skills/sm/SKILL.md:27,29,36 (also README.md:18) The run file `work/unattended-run.md` "in the main checkout" is an untracked, non-ignored file inside the tracked `work/` folder. It dirties the main checkout, and a later `git add work` or `git add -A` there commits it. It is also never cleared, so the next unattended run's end-of-run summary lists PRs from earlier runs (which may be merged by then) and earlier parks, which breaks AC5 ("every PR opened in the run ... still open and unmerged") → Write it to `$(git rev-parse --git-common-dir)/unattended-run.md` instead. That file is inside `.git`, shared by every worktree, never tracked and never in any branch. Delete it right after the summary and promise are printed. Update README.md:18 and the max-iterations line (SM must tell the user the path and to delete it). Adjust structure.test.js if it pins the path (confidence 85)
- [Important] roles/sm/skills/sm/scripts/growth.js:176 Every `type: user` entry whose text contains `/roles:sm` counts as an item start. Real transcripts also hold such entries that are not item starts: `isMeta` skill re-invocation notes, `<task-notification>`s and compaction summaries. In the checked transcript all 4 matches were of these kinds. In a ralph-loop pass the "Stop hook feedback: /roles:sm next unattended" entry is followed by an assistant Skill call and then an `isMeta` re-invocation note, so one pass can count twice. That roughly halves the measured growth per item and can flip the AC8 verdict → Count only non-meta user entries whose text starts with `<command-name>/roles:sm` or `Stop hook feedback:` (and contains `/roles:sm`). Skip `isMeta`, `isCompactSummary` and `<task-notification>` entries. Add a growth.test.js case with those entries (confidence 85)
## Minor
- README.md:18 "answer there, remove the label, and it is picked up again": nothing reads the answer from the issue comment. In an unattended run a re-picked M/L item just parks again at the checkpoint. Say that answered items continue with an attended `/roles:sm #<n>`
- roles/sm/skills/sm/SKILL.md:111 BA `MODE: revise` returning `questions` ("means ask the user") has no unattended outcome. Unattended runs cannot reach it today, because M/L park at the checkpoint first
- roles/sm/skills/sm/SKILL.md:41 "`BACKLOG EMPTY`: report that and stop" does not point to the unattended summary and promise at :29. Add "(unattended: see Unattended runs)"
## Out of scope
- none
