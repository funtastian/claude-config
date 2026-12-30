# Design #124
`SKILL` = `roles/sm/skills/sm/SKILL.md`, `ST` = `roles/structure.test.js`, `RR` = `hooks/remove-replaced.test.js`. Line numbers are those at BASE.

## Constraints
- **PR #123 is unread** (no git or network tool here). Its SKILL hunks are the first input for the Dev. Git also conflicts on adjacent hunks, and one bullet is one line. So every line #123 changes, plus the line directly before and after it, stays byte-identical and in place, even inside a block that otherwise moves. This rule wins over every edit listed below.
- **PR text comes from implement.md:** `conductor.js:247` puts only the first 3 non-empty lines of `## Summary` in the PR body, then links implement.md. So AC9's numbers must be in those 3 lines, and AC10's list goes in implement.md. `- ` lines under `## Out of scope` are filed as issues (`conductor.js:297`), so the list never goes there.
- **Global rules are one file:** `cloud/setup.sh:15` fetches only `global/CLAUDE.md`. Nothing moves out of it.
- **Fixed wording, global** (`RR:46-73`): headings `## Roles`, `## Model...`, `## Worktrees...`; Worktrees section at most 6 lines, without "merge" or "remove" in its body, with `two or more independent`, `risky or experimental`, `keep working in the main tree`, `outside the SM`, `SM item already gets its own worktree`; Model with the three tiers in backticks, `` Role agents (`roles:*`) carry their own model `` and `no model choice at spawn`; no `/goal`.
- **Fixed wording, SKILL** (stays there): `ST:66-71, 110-129, 166-169, 201-204, 251-260, 319-359, 378-392, 437-440, 450-452`. Step numbers and headings stay: steps refer to each other by number and tests slice on headings.
- **Assertions on moved text:** `ST:135, 138, 139, 140, 246-248, 291, 297-299, 453`. They may only change which file they read.
- SKILL refers to its own files as `<this skill's base directory>/...` (`SKILL:51`). Roles keep on-demand text in `ref/`. The new texts have no third-party source, so no attribution line.
- The SKILL frontmatter stays verbatim: its description decides when the skill fires.

## Options
### Option A: one reference file per condition
Three files in `roles/sm/skills/sm/ref/`: `unattended.md`, `release.md`, `retro.md`. SKILL keeps each condition and one read instruction. Behind each instruction sits the full procedure for that condition.
Trade-offs: a run loads exactly the text whose condition holds; one place per procedure. Cost: three files, three pointers.
### Option B: one shared reference file
`ref/rare.md` with three sections; SKILL points to it from three places.
Trade-offs: one file, but every unattended pass also loads the release and retrospective text, and the interface grows: the SM must know which section applies.
### Option C: SKILL for attended runs only
Every unattended word, including the short notes inside steps 0, 3 and 10, moves to one overlay file that changes the steps by number.
Trade-offs: smallest SKILL, but poor locality: a step and its unattended exception live in two files and drift apart, and the exception is no longer there at the moment it applies.

## Decision
Option A. It is the deepest split: a one-line interface (condition, then read) hides a whole procedure, and each condition already exists as a seam in SKILL. It keeps exceptions next to their step (locality) and copies the existing `ref/` pattern (`roles/release/agent.md:16`).
Rejected: B, loads unneeded text in every unattended pass. C, breaks "reaches the agent at the moment it applies" and plan.md's first assumption.
Reuse: the `ref/` pattern and the `read(rel)` helper (`ST:302`). There is no performance or memory number beyond the byte limits in AC1 and AC2; the moves alone meet AC2.

**What goes where**
| Base text | SKILL keeps | Reference file gets |
|---|---|---|
| `SKILL:25-41` Unattended runs | Heading; both triggers; "otherwise attended: ask the user as written below"; the literal rule `never ask, never wait, never merge except through the merge gate` (step 4); the instruction to read `ref/unattended.md` before any other step, in every pass, even if an earlier pass read it | `unattended.md`: run file, park, foreground only, stay in the repo root, one item per pass and `--unattended`, `BACKLOG EMPTY` with the summary template, max-iterations |
| `SKILL:50` unattended part of a blocked bootstrap | `` (unattended: add `UNATTENDED: yes`) `` and `(unattended: "Blocked bootstrap" in ref/unattended.md)`; the attended path unchanged | `unattended.md`, section "Blocked bootstrap": no parking or labels, the run file line, the ending, the last line `blocked at bootstrap: <reason>, needs you`, both example reasons |
| `SKILL:103-108` Release | Heading; the whole condition line including "No deploy setup: stop"; then: read `ref/release.md` before acting | `release.md`: the four bullets, including the unattended one |
| `SKILL:110-115` Epic retrospective | Heading; when it runs and all its conditions; then: read `ref/retro.md` before acting | `retro.md`: update the default branch first, no dispatch, the four bullets |

Short unattended notes in steps 0 and 3 stay (`SKILL:52, 75, 79, 83`). The reference files use `R`, `C` and step numbers as SKILL defines them.

**Trim list.** Delete or merge only these. Anything else may only be reworded with the same condition, exceptions, limits, commands and literal output. When in doubt, keep the text.
- Global `:9` second sentence: restates the first and the heading.
- Global `:46` "issues and labels are its backlog": stated at `:39`. Keep "no Project".
- Global `:47` "Keep it a plain workspace": restates "none of these".
- Global `:49` "one commit per PR", "no merge or role/status commits": both follow from squash-only.
- Global `:53`/`:54` "merge only when green" is stated twice: keep it once, for all repos, and keep that it is the gate where checks cannot be required.
- Global `:57`/`:59` recommend and offer, `:60` "Only name things you know exist; never invent names": one statement each.
- Global `:12`, `:15`, `:17`, `:18`, `:36`, `:37`, `:52`, `:58`: reword only.
- The "once per task, not after a no" lines (`:17`, `:26`, `:61`) stay separate: their limits differ.
- SKILL `:11` "You never fix it in passing": merge into the no-sidework sentence.
- SKILL `:27` and `:32` both say read, delete, then print the summary: state it once in `unattended.md`.
- SKILL `:50` repeats the `BACKLOG EMPTY` ending: refer to it inside `unattended.md`, but state that here one more line follows the promise.
- SKILL `:63` "(this step, before picking a lane)": the step order says it.
- SKILL `:92` "So only bug fixes and chores merge by themselves": a conclusion from the list before it.
- Rules that are in both base files stay in both. "Do not carry on by hand" (`:84`) and "never wait" (`:70`, `:83`) stay: each applies at its own moment.

## Assumptions
- If #123 changes a line in a block that moves, that line and its neighbours stay in SKILL and the rest of the block moves. The read instruction then goes on a line that does not touch #123's hunk.
- If #123 is merged by then, compare with `origin/main` instead of the PR head.
- AC7 covers only SKILL. A conflict in another file, such as the version in `plugin.json`, is noted in implement.md, not solved here.
- Moving the blocked-bootstrap text fits plan.md: it is a procedure, not a short note, and every unattended pass has already read the reference file.

## Tasks
1. Fetch PR #123 (`git fetch origin pull/123/head`, no checkout) and list in implement.md, under `## PR #123`, the SKILL lines it changes and the locked lines that follow from that; note its head SHA and whether it is merged | files: `work/124/implement.md` | covers: AC7
2. Move the unattended procedure. Red: new test that SKILL's section has both triggers, the quoted rule, `ref/unattended.md`, "before any other step" and "every pass", and that the target exists; point `ST:135, 138-140, 246, 247, 297-299` at `ref/unattended.md`, and let `ST:248` check both files. Green: create the file and shorten SKILL | files: `ST`, `SKILL`, `roles/sm/skills/sm/ref/unattended.md` | covers: AC2, AC3, AC4, AC8
3. Move the release procedure. Red: new test that step 10 has its condition (merged, deploy setup) and an instruction to read an existing `ref/release.md` before acting; `ST:291` reads step 10 plus that file. Green: move the bullets | files: `ST`, `SKILL`, `roles/sm/skills/sm/ref/release.md` | covers: AC2, AC5, AC8
4. Move the retrospective procedure. Red: new test that step 11 has its conditions (`## Parent`, no open child, no `## Retro` comment) and an instruction to read an existing `ref/retro.md` before acting; `ST:453` reads that file. Green: move the text | files: `ST`, `SKILL`, `roles/sm/skills/sm/ref/retro.md` | covers: AC2, AC5, AC8
5. Tighten the rest of SKILL by the trim list, skipping locked lines; the tests stay green | files: `SKILL` | covers: AC2, AC6
6. Tighten `global/CLAUDE.md` by the trim list; `RR` stays green and unchanged | files: `global/CLAUDE.md` | covers: AC1, AC6
7. Compare rule by rule: go through both files at BASE (`git show <BASE>:<path>`) sentence by sentence, find each condition, exception, limit, command and literal text in the new files, and restore what is missing, weaker or stricter | files: `global/CLAUDE.md`, `SKILL`, the three reference files | covers: AC6
8. Check the merge after the last SKILL commit: `git merge-tree --write-tree HEAD <head of #123 or origin/main>` lists no conflict in SKILL. If it does, restore the lines in that hunk and repeat. Record the command and result | files: `SKILL`, `work/124/implement.md` | covers: AC7
9. Write `## Moved and removed rules` in implement.md: one line per moved or removed rule (`<base file:line> <rule> → <new place>`) and one line per deleted sentence with its reason; check it against `git diff <BASE>` so that no deletion is missing | files: `work/124/implement.md` | covers: AC10
10. Write `## Summary` in implement.md as exactly 3 non-empty lines: what changed; bytes before → after for both files; bytes of each reference file. Take the numbers from `wc -c` at the final commit, and measure again in a later round | files: `work/124/implement.md` | covers: AC1, AC2, AC9
11. Run `node --test` through `checks.js`; confirm in the diff of `ST` that every old assertion is still there and only the file it reads changed | files: `ST` | covers: AC8

Estimated size: about 250 changed lines.

## Coverage
Coverage: 10/10; unserved tasks: none

## Out of scope
- none
