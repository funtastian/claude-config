# Review #9
VERDICT: changes-requested
## Checks
- `node --test roles` → 52 pass, 0 fail
- lint / build → none in project (no package.json)
- `git status --short` in the worktree → clean; no `unattended-run.md` in the git common dir
- `node growth.js` on the 2 real typed-`/roles:sm` transcripts (`~/.claude/projects/C--Users-Kontrabastian-Documents-projects-claude-config/3d5bca2d-....jsonl`, `72a2b329-....jsonl`) → `item 1: 51278` and `item 1: 50895` (round 2: `[]`). Round-2 finding 1 is fixed for typed commands
- real ralph-loop re-feed entries (grep `Stop hook feedback` over `~/.claude/projects/*/*.jsonl`: 3 sessions, lines 141, 5428, 12510) → every one is `{"type":"user","isMeta":true,"message":{"content":"Stop hook feedback:\n\n<prompt>"}}`
- ralph-loop `hooks/stop-hook.sh:180-187` → re-feeds the prompt as `"decision":"block","reason":$prompt`, which the transcript stores as that isMeta entry
- `itemStarts` on a real-format 3-pass ralph run (non-meta `<command-name>/ralph-loop:ralph-loop</command-name>` with args `"/roles:sm next unattended"`, then 2 isMeta `Stop hook feedback:\n\n/roles:sm next unattended` entries, each followed by an assistant usage of 100/200/300) → `[ 100 ]`
## Spec
- Round 2 finding 1 (typed `/roles:sm` and first ralph pass not counted) → met: growth.js:23-25; growth.test.js new "real transcript format" test; verified on 2 real transcripts
- Round 2 finding 2 (promise must be the last text) → met: SKILL.md:27,30 read and delete the run file first, then print the summary and `<promise>BACKLOG EMPTY</promise>` with no tool call or text after it
- Round 2 Minor "older than 24 h" → met (SKILL.md:27 "last modified more than 24 h ago")
- AC3 every ask point states its unattended outcome → met (unchanged; structure.test.js)
- AC4 attended asks unchanged → met
- AC5 end-of-run list → met in the instructions (SKILL.md:30-36); live check by the SM after merge
- AC8 tool for input tokens per item → wrong: ralph passes 2..N are not counted (see Findings)
- AC10 README → met (README.md:18)
- AC1, AC2, AC6, AC7, AC9 (live run) → not checked here; the SM checks them after merge
- No unrequested scope → met
## Findings
- [Important] roles/sm/skills/sm/scripts/growth.js:19 returns false for every `isMeta` entry before the `Stop hook feedback:` rule at :26 is reached. Real ralph-loop re-feeds are stored with `isMeta: true` (3 of 3 real transcripts), so that rule never fires. Every pass after the first is dropped: a real-format 3-pass ralph run gives `[ 100 ]` and "need at least 2 items for a growth verdict". The unattended run's AC8 measurement therefore fails exactly where it is needed. Round 2's code had the same problem, and it went unseen because the fixture at growth.test.js:52 builds `Stop hook feedback:` as a non-meta entry, which is a made-up format → Before the isMeta exclusion, accept an `isMeta` user entry whose text starts with `Stop hook feedback:` and contains `/roles:sm`. Keep excluding other isMeta entries such as `(Re-invocation of /roles:sm ...)`. Change the fixture to the real shape `raw({ type: 'user', isMeta: true, message: { content: 'Stop hook feedback:\n\n/roles:sm next unattended' } })`, and add a test for a ralph command followed by 2 meta stop-hook re-feeds that expects 3 starts (confidence 90)
## Minor
- roles/sm/skills/sm/scripts/growth.js:16-17 the comment "isMeta notes ... are not starts" will be wrong once the fix above lands; update it together with the code
- roles/sm/skills/sm/SKILL.md BA `MODE: revise` returning `questions` still has no unattended outcome (carried over; unreachable today because M/L park at the checkpoint)
- growth.js does not count SM starts that the model triggers through the Skill tool (an assistant `Skill` tool_use with `skill: "roles:sm"`, for example in the current SM session at line 1568 and line 2027). README.md:18 presents growth.js as the general measure. Unattended runs are unaffected once the finding above is fixed
## Out of scope
- none
