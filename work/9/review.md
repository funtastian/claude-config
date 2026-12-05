# Review #9
VERDICT: changes-requested
## Checks
- `node --test roles` → 51 pass, 0 fail
- lint / build → none in project
- `git -C <main checkout> status --short` → clean; no `work/unattended-run.md` in the main checkout; no `unattended-run.md` in the git common dir
- growth.js `itemStarts` run against 2 real session transcripts that each contain a typed `/roles:sm` command (`~/.claude/projects/C--Users-Kontrabastian-Documents-projects-claude-config/3d5bca2d-....jsonl`, `72a2b329-....jsonl`) → `[]` both times (round-1 code counted them)
- real transcript format of a typed slash command (grep over `~/.claude/projects/*/*.jsonl`) → `"<command-message>roles:sm</command-message>\n<command-name>/roles:sm</command-name>\n<command-args>#21</command-args>"`: the text starts with `<command-message>`, not `<command-name>`
- ralph-loop `hooks/stop-hook.sh:90-137` → takes the last `text` block among the last 100 assistant lines and ends the loop only if that block holds `<promise>BACKLOG EMPTY</promise>`
## Spec
- Round 1 finding 1 (run file in the main checkout's `work/`, never cleared) → fixed: SKILL.md:27-30,37 and README.md:18 now use `$(git rev-parse --git-common-dir)/unattended-run.md`, cleared after the summary and when older than 24 h. But the new order "promise, then delete" breaks the promise (see Findings)
- Round 1 finding 2 (growth.js over-counts) → fixed for isMeta, compaction summaries and task-notifications (growth.test.js new cases), but the new matcher now misses real typed `/roles:sm` commands (see Findings)
- Round 1 Minors → README re-pick wording fixed (README.md:18); SKILL.md:42 now points to Unattended runs
- Unattended loop command, promise only on `BACKLOG EMPTY` → met (README.md:18, SKILL.md:26,30)
- AC1, AC2, AC5–AC9 (live run) → not checked here; the SM checks them after merge
- AC3 every ask point states its unattended outcome → met (unchanged since round 1; structure.test.js:132)
- AC4 attended asks unchanged → met
- AC5 end-of-run list holds only this run's PRs → partly: the run file is now cleared, but the final output can end up as `none`/`none` (see Findings)
- AC8 tool for input tokens per item → wrong: typed `/roles:sm` starts and the first ralph pass are not counted (see Findings)
- AC10 README → met (README.md:18)
- No unrequested scope → met
## Findings
- [Important] roles/sm/skills/sm/scripts/growth.js:22 `/^(<command-name>)?\/roles:sm/` never matches a typed slash command, because real transcripts store it as `<command-message>roles:sm</command-message>\n<command-name>/roles:sm</command-name>...`. Two real SM transcripts give `[]`. The first ralph pass (`<command-name>/ralph-loop:ralph-loop</command-name>` with args `"/roles:sm next unattended"`) is not counted either, so AC8 loses its first data point, and the README's general "measure token growth per item" use gives "no /roles:sm item starts found" for attended sessions. The test fixture at growth.test.js:55 uses a made-up format, so the tests pass anyway (round 1's suggested wording caused this) → Match `<command-name>/roles:sm</command-name>` anywhere in the text, and `<command-name>/ralph-loop:ralph-loop</command-name>` whose args contain `/roles:sm`, plus the existing `Stop hook feedback:` rule. Change the fixtures to the real format (`<command-message>roles:sm</command-message>\n<command-name>/roles:sm</command-name>\n<command-args>next</command-args>`) and add a ralph-loop command case (confidence 90)
- [Important] roles/sm/skills/sm/SKILL.md:30 (also :27) "print the end-of-run summary ..., then `<promise>BACKLOG EMPTY</promise>`, then delete the run file". The delete is a tool call after the promise. The stop hook reads only the last text block of the turn, so any closing text after the delete ("Run file deleted.") hides the promise and the loop goes on. The next pass finds no run file and prints a summary with `none`/`none` as the final output, which breaks AC5 and can run on to the cap → Read the run file, delete it, then print the summary and `<promise>BACKLOG EMPTY</promise>` as the very last text of the pass, with no tool call or text after it. Update the Rule sentence at :27 to match (confidence 80)
## Minor
- roles/sm/skills/sm/SKILL.md:27 "older than 24 h" does not say by what measure; say "last modified more than 24 h ago"
- roles/sm/skills/sm/SKILL.md:111 BA `MODE: revise` returning `questions` still has no unattended outcome (carried over from round 1; unreachable today because M/L park at the checkpoint)
## Out of scope
- none
