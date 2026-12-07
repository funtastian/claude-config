# Review #96 (round 2)
VERDICT: changes-requested
## Checks
- `node --test roles/` → 115 pass, 0 fail
- `git status --short` (before writing review.md) → clean
- `git ls-tree origin/main work/` → work/<n>/ folders are on the default branch (work/4 … work/95). The merges are single-parent squash commits, e.g. f8c660e (#100) brings in work/95/{issue,implement,review,status}.md. So step 11's data source exists after a merge.
- No lint or build in this repo.

## Spec
- Round 1, trigger has no defined moment → fixed (SKILL.md:51: housekeeping runs step 11 for merged items before it removes the worktree; :169 updates the default branch first). Every merged item passes through housekeeping once, because its worktree is removed only there.
- Round 1, not idempotent → fixed (:169 skips the retro if the epic has a `## Retro` comment; :173 posts it. Housekeeping handles worktrees one at a time, so of two children merged together, only the first one triggers the retro).
- Round 1, README line violated the lean rule → fixed (the diff touches only SKILL.md).
- Round 1 Minor (duplicate "nothing is fixed") → fixed.
- Trigger, combined diff and logs, follow-ups as issues, REST only → met.
- Four review points → three are met. Knowledge candidates → wrong (finding below).
- Lean rule → met, except for the knowledge-candidate line, which gives no clear action.

## Findings
- [Important] roles/sm/skills/sm/SKILL.md:170-171 "Knowledge candidates kept but never accepted" is too vague to act on, for three reasons. (a) The read list at :170 covers only status.md, review.md and implement.md. Candidates also live in plan.md, design.md and test.md (5b, :134). (b) In attended runs, step 5b records nobody's reply, so a rejected candidate can't be told apart from a kept one. (c) No output is defined. Step 8 files `## Findings` and `## Out of scope` items, and a kept glossary term is neither. → Make it concrete in one line. At :170, read "the `## Knowledge candidates` sections of all the children's phase files". At :171, replace the point with: "knowledge candidates whose term is not in CONTEXT.md: file one `chore` issue `Review knowledge candidates from epic #<e>` that lists each one (term, definition, where seen) for the user to accept or reject." It is worth keeping, because unattended runs (5b step 5) keep every candidate without asking, so this is the only place they get a second look. A candidate that was rejected in an attended run would show up once more, which is cheap. The alternative is to drop the point and record that decision in issue.md, as the lean rule says. I recommend the concrete version. (confidence 85)

## Minor
- SKILL.md:173 "Then close the epic." was not asked for in the spec (the `## Retro` check already makes the retro idempotent). It is harmless, and an epic whose children are all done is finished, so keep it. Mention it in the PR body.

## Out of scope
- work/95/status.md on origin/main has no `<role> round <k> <tokens>K` lines, even though SKILL.md:45 requires them. That leaves the retro's "roles that ran OVER BUDGET" point with no data until the SM writes the token log. This is an existing gap in how the SM follows step 45.
- roles/structure.test.js:305 `split('## 10. Release')[1]` now also takes in step 11 (carried over from round 1).
