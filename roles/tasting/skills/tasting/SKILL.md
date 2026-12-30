---
name: tasting
description: Improve how the kitchen works. Adds up what cost time in finished items (blockers, redundant tests, repeated or needless work and more), rates it, and turns the worst repeat into one fix. Use for /roles:tasting.
disable-model-invocation: true
---

# Tasting

Separate from `/roles:sm`: that one cooks items, this one improves the cooking. It changes no code. Its only output is one issue, which then goes through the SM like any other and always waits for the user's merge.

Paths start at the folder of this file. `S` is `scripts/tasting.js` there, `R` is `owner/repo`. GitHub access: `gh api` (REST) only.

## 1. Collect
Done before you start: every role writes `## Friction` (`../../friction.md`), and the SM logs each item to `.kitchen/log/<n>.json`. Never edit a log.

## 2. Add up and rate
`git fetch origin`, then `node S rank <repo root> origin/<default branch> R`. The script counts and rates; do not recount. Act on its first line:
- `NOT DUE`, `NOTHING REPEATED`, `OPEN REVIEW`: report that line and stop.
- `PAUSED`: report it. The user may override; otherwise stop.
- `FIX <type>`: step 3. `UNDO <issue>`: step 4.

## 3. One fix
- Read only the items it lists, and find the one cause most of them share. No shared cause: say so in the issue and propose nothing bigger than the evidence.
- Choose the highest level that works, as in `../../../kitchen/skills/correct/SKILL.md`: structure, type, lint, test, and a written rule last. Dropping a step, a check or a rule is a fix too, and the best one for `needless-step`, `repeated-work` and `bloat`. A new written rule must replace an old one: name it.
- File one issue titled `Make <mistake> impossible`, labels `chore`, `prio:2`, `ready`, `kitchen-review`. Body, short: the cause, the items, the fix, `Done when:` with a check that fails on a past case, then the script's output with its last line (`<!-- kitchen-review ... -->`) unchanged. The next tasting reads that line.
- **The cause is in the `roles` plugin** and R is another repo: label it `needs-you` instead of `ready`, and add a text the user can file in the plugin's repo. That repo may be public: only the type, the counts and the proposed change, never names, code or notes from R.

## 4. Undo
The last fix did not lower its rate. File one issue `Undo #<n>?`, labels `chore`, `needs-you`, `kitchen-review`: the two rates, what to revert or try instead, your recommendation, and the script's last line unchanged.

## 5. Report
At most 4 lines: the top three types with their scores, the issue filed, the result of the last fix, and what share of the tokens improving took.
