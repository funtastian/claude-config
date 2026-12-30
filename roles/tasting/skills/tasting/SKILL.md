---
name: tasting
description: Improve how the kitchen works. Every finished item is judged from its trace by scorers (redundant tests, repeated or needless work, skipped instructions, blockers and more); the scorer that fails most becomes one fix. Use for /roles:tasting.
disable-model-invocation: true
---

# Tasting

Separate from `/roles:sm`: that one cooks items, this one improves the cooking. It changes no code. Its only output is one issue, which then goes through the SM like any other and always waits for the user's merge.

Paths start at the folder of this file. `S` is `scripts/tasting.js` there, `R` is `owner/repo`. GitHub access: `gh api` (REST) only.

## 1. Trace and score
Done before you start, for every item:
- **Trace:** a hook writes each role run to `<git common dir>/kitchen-traces/<n>.jsonl`, in the entry format of Beads' `interactions.jsonl`: `llm_call` and `tool_call` events with an id, append-only. Traces stay on the machine that cooked the item and are never pushed: they hold prompts and output.
- **Score:** the Taster, which did none of the work, answers each question in `../../scorers.md` with pass, fail or insufficient. A fail must name trace entries; the script rejects invented ones, and adds each verdict to the trace as a `label` entry (`good` or `bad`) pointing at its parent.
- **Log:** the verdicts go to `.kitchen/log/<n>.json`. Never edit a log or a trace.

## 2. Find the pattern
`git fetch origin`, then `node S rank <repo root> origin/<default branch> R`. It adds up failures per scorer over all items since the last tasting; do not recount. Act on its first line:
- `NOT DUE`, `NOTHING REPEATED`, `OPEN REVIEW`: report that line and stop.
- `PAUSED`: report it. The user may override; otherwise stop.
- `FIX <scorer>`: step 3. `UNDO <issue>`: step 4.

## 3. One fix
- Read only the failures it lists; where the trace is on this machine, also the entries they point at (search the ids). Find the one cause most of them share. No shared cause: say so in the issue and propose nothing bigger than the evidence.
- Choose the highest level that works, as in `../../../kitchen/skills/correct/SKILL.md`: structure, type, lint, test, and a written rule last. Dropping a step, a check or a rule is a fix too, and the best one for `needless-step`, `repeated-work` and `bloat`. A new written rule must replace an old one: name it.
- File one issue titled `Make <mistake> impossible`, labels `chore`, `prio:2`, `ready`, `kitchen-review`. Body, short: the cause, the items, the fix, `Done when:` with a check that fails on a past case, then the script's output with its last line (`<!-- kitchen-review ... -->`) unchanged. The next tasting reads that line.
- **The cause is in the `roles` plugin** and R is another repo: label it `needs-you` instead of `ready`, and add a text the user can file in the plugin's repo. That repo may be public: only the scorer, the counts and the proposed change, never names, code or notes from R.

## 4. Undo
The last fix did not lower its rate. File one issue `Undo #<n>?`, labels `chore`, `needs-you`, `kitchen-review`: the two rates, what to revert or try instead, your recommendation, and the script's last line unchanged.

## 5. Report
At most 4 lines: the three scorers that failed most with their pass rates, the issue filed, the result of the last fix, and the share of the tokens that fixes and judging took.
