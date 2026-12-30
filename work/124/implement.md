# Implement #124
## Summary
Trimmed duplicated wording and moved the SM's unattended, release and retrospective details into `ref/` files read only when their condition holds; no rule changed.
Bytes before → after: `global/CLAUDE.md` 7250 → 6846; `roles/sm/skills/sm/SKILL.md` 14547 → 11695 (on top of #123; 14776 → 11924 before it).
New reference files: `ref/unattended.md` 2249, `ref/release.md` 778, `ref/retro.md` 107 bytes.
## Behaviors
- Unattended: SKILL keeps triggers, the rule and "read the reference first" → `SM skill alone says when a run is unattended and to read the reference first (#124)` (red → green)
- Release: condition stays, reference read before acting → `SM skill keeps the release condition and reads the reference before acting (#124)` (red → green)
- Retrospective: conditions stay, reference read before acting → `SM skill keeps the retrospective conditions and reads the reference before acting (#124)` (red → green)
- Global rules tightened in place → existing `hooks/remove-replaced.test.js`, unchanged (green)
## Verification
`node --test` (checks.js) → 2125 passed, 0 failed
`git merge-tree --write-tree HEAD origin/main` (ed13c21 with ebdaac8) → exit 0, no conflict
`node --test` on that merged tree (throwaway copy) → 2131 passed, 0 failed
## PR #123
Head `d36a549fbd807fff189e2bc499a8b6b7760461cd`; merged to `main` as `ebdaac8`, after BASE. Base lines of SKILL.md it changes or deletes: 47, 70, 77, 87-89, 92, 113, 116-118. Kept byte-identical with their neighbours: 46-48, 69-71, 76-78, 86-93, 112-118.
## Moved and removed rules
Base file lines at `2b8e625`. SKILL = `roles/sm/skills/sm/SKILL.md`.

Moved:
- SKILL:27 run file path, 24 h expiry, lists only its own PRs and parks → `ref/unattended.md`, "Run file"
- SKILL:27, 32 the summary-printing pass reads and deletes the run file first → `ref/unattended.md`, `BACKLOG EMPTY` bullet (stated once)
- SKILL:28 park → `ref/unattended.md`, "Park"
- SKILL:29 foreground only → `ref/unattended.md`, "Foreground only"
- SKILL:30 stay in the repo root → `ref/unattended.md`, "Stay in the repo root"
- SKILL:31 one item per pass, `--unattended` → `ref/unattended.md`
- SKILL:32-40 `BACKLOG EMPTY`, summary template, promise → `ref/unattended.md`
- SKILL:41 max-iterations → `ref/unattended.md`, last bullet of the main list
- SKILL:50 unattended blocked bootstrap (no park or label, run file line, ending, last line, examples) → `ref/unattended.md`, "Blocked bootstrap"; SKILL points there
- SKILL:105-108 release prepare, statuses, per-stage yes, gate failure, unattended release → `ref/release.md`
- SKILL:111 update the default branch first; no dispatch, read the data yourself → `ref/retro.md`

Deleted or merged:
- SKILL:11 "You never fix it in passing." → merged into the sentence before ("never a fix in passing")
- SKILL:50 repeated description of the `BACKLOG EMPTY` ending → replaced by "as for `BACKLOG EMPTY` above" plus the one extra last line
- SKILL:63 "(this step, before picking a lane)" → the step order says it
- global:9 "Lean context means no waste, not guessing." → restates the sentence before and the heading
- global:46 "issues and labels are its backlog" → stated in the Roles section ("Backlog = GitHub issues")
- global:47 "Keep it a plain workspace." → restates "none of these"
- global:49 "one commit per PR on `main`, no merge or role/status commits" → follows from squash only
- global:53 "Merge only when it's green." and :54 "merge only when green" → one statement, the last bullet of the same section
- global:57, 59 "a concrete offer" / "recommend it" wording, :60 "never invent names" → each said once ("Only name things you know exist")

Reworded only (same rule): global:12, 15, 16, 17, 36, 37, 52, 54, 57, 58.
## Deviations
- #123 is merged, so AC7 was checked against `origin/main`; the branch was not rebased onto it.
- `ref/retro.md` holds only the one sentence that could move, because SKILL:112-115 are locked. The pointer costs about as many bytes as the move saves; it is there for AC5. The retrospective bullets can move once the branch sits on `main`.
- design.md planned `ST:453` to read `retro.md`; unchanged, since "through step 8" stays in SKILL.
## Out of scope
- none
