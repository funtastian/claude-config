# Review #96
VERDICT: changes-requested
## Checks
- `node --test roles/` → 115 pass, 0 fail
- `git status --short` (before writing review.md) → clean
- No lint or build in this repo (no package.json at root).

## Spec
- SM skill states the trigger → partial. SKILL.md:169 names the condition (merged item, `## Parent` epic, no other child open), but not when the SM checks it. Step 10 says when merges are seen: the user says so, or `next` finds them. Step 11 doesn't say that, and step 0 housekeeping, the only place a merge is found in an unattended pass, doesn't call step 11. See finding 1.
- Four review points (what worked, rework rounds, over-budget roles, knowledge candidates) → met (SKILL.md:171).
- Review of the epic's combined diff and the run logs → met (SKILL.md:170: status.md logs, review/implement notes, `git diff --stat` of the merged PRs; `work/<n>/` is committed and stays on the default branch, as `work/10…` on BASE shows).
- Follow-ups filed as issues, not fixed → met (SKILL.md:172 reuses step 8; step 8 dedups against open issues).
- No new role → met (no dispatch; README:39 and implement.md confirm).
- GitHub REST only → met (step 11 says "check with REST"; the child list is in the epic body, which PO slice appends there (roles/po/agent.md:28); comments use the REST calls at the top of the skill).
- No endless filing loop → met for chains: step 8 follow-ups carry no `## Parent`, so merging them never triggers another retro. Not met for repeats: the retro can run twice for one epic (finding 2).
- Lean rule ("add no instruction that changes no behavior") → wrong for README:39 (finding 3).

## Findings
- [Important] roles/sm/skills/sm/SKILL.md:169 (and :51) The trigger has no defined moment. Unattended, the user never says "merged". The only place an unattended pass sees a merge is step 0 housekeeping, and housekeeping only removes the worktree. So when the last child is merged between runs, the retro never fires. This also happens attended when the user just types `next`. → Fix: in step 0 housekeeping, for a merged PR, run step 11 for its issue before removing the worktree. Change step 11's first line to "Runs when the user says a PR is merged or step 0 finds one merged, and …". Also say to update the main checkout's default branch first, as step 10 does, so the last child's `work/<n>/` files are present. (confidence 82)
- [Important] roles/sm/skills/sm/SKILL.md:169 The retro is not idempotent. The documented unattended workflow ends with "merge them yourself". If the user merges the last two children of an epic together, both meet "no other child of that epic is open", so the retro runs twice. That means two epic comments and a second round of step 8 (mostly "Seen again" comments). → Fix: add to the trigger "and the epic has no comment starting `Retrospective`", and have the comment at :173 start with `Retrospective`. (confidence 85)
- [Important] roles/README.md:39 This line changes no behavior, which violates the spec's lean rule. The token log (SKILL.md:45) only covers role dispatches, and step 11 already says "No dispatch", so the SM would never log or budget the retro anyway. → Fix: delete the line, and with it the README change. (confidence 85)

## Minor
- roles/sm/skills/sm/SKILL.md:169 "nothing is fixed here" repeats :172 "(issues, not fixes)". Keep one of them.

## Out of scope
- roles/structure.test.js:305 `sm.split('## 10. Release')[1]` takes everything after step 10, which now includes step 11. Any later step that happens to contain the keywords would pass the step-10 assertions. Today all keywords are in step 10 itself, so nothing passes wrongly yet.
