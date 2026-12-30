# Plan #124: Trim global/CLAUDE.md and the SM skill without changing rules
## Goal
The global rules load in every session and the SM skill in every SM run, so each needless byte is paid for again and again. Both get smaller, while every rule keeps its meaning and still reaches the agent when it applies.
## Scope
- Global rules: remove duplicates and text that adds no information; use dense known terms instead of explanations.
- SM skill: the same, plus move rarely used parts to reference text that is read only when needed, with the skill saying when to read it.
- Report the size before and after, and where each removed or moved rule now lives.
- Keep the repo tests passing and avoid a conflict with open PR #123.
## Out of scope
- Any new, changed or dropped rule.
- Role prompts and scripts.
- Other skills and the READMEs.
- The lines of the SM skill that PR #123 changes, even if they could be shorter.
## User stories
1. As the user, I want the two most loaded files smaller, so that every session and SM run costs fewer tokens.
2. As the user, I want to see where each removed or moved rule went, so that I can check that nothing was lost.
## Acceptance criteria
- **AC1** When a session loads the global rules, the global rules file shall be smaller than 7250 bytes.
- **AC2** When an SM run loads the SM skill, the skill file shall be smaller than 14776 bytes.
- **AC3** When a pass is unattended, the SM skill shall tell the SM to read the unattended reference text before any other step of that pass, in every pass.
- **AC4** When the SM has read only the skill file, that file shall still state how to recognize an unattended run and the rule "never ask, never wait, never merge except through the merge gate".
- **AC5** When the condition for the release step or the epic retrospective is met, the SM skill shall tell the SM to read that step's reference text before acting on it; both conditions stay in the skill file.
- **AC6** When any rule of the two base files is looked up after the change, the global rules, the SM skill or its reference text shall state it with the same condition, exceptions, limits, commands and literal output texts.
- **AC7** When this branch and PR #123 are merged together, the SM skill shall merge without a conflict.
- **AC8** When the repo test suite runs, it shall pass with every existing assertion kept; an assertion about moved text may only change where it looks.
- **AC9** When the PR is opened, its description shall state the bytes before and after for both files and the size of each new reference text.
- **AC10** When the user opens the implementation record linked from the PR, it shall list every removed or moved rule with where it now lives, and every sentence deleted as uninformative with the reason.

| AC | Input | Expected output | Test |
|----|-------|-----------------|------|
| AC1 | Global rules file on this branch | Below 7250 | `wc -c` on the file |
| AC2 | SM skill file on this branch | Below 14776 | `wc -c` on the file |
| AC3 | Skill text on unattended runs | An instruction to read the reference text first, in every pass; the target exists | Repo test on the instruction and the target |
| AC4 | Skill file alone | Both triggers (`next unattended`, ralph-loop prompt) and the quoted rule are present | Repo test on the skill file |
| AC5 | Release and retrospective steps in the skill file | Each has its condition and an instruction to read its reference text; the targets exist | Repo test on both steps and their targets |
| AC6 | Every rule in both files at the base commit | Each found once or more in the new text, none missing, weaker or stricter | Rule-by-rule comparison of base and new text by the Tester, repeated by the Reviewer |
| AC7 | This branch and the head of PR #123, or `main` if #123 is merged by then | No conflict in the SM skill | `git merge-tree --write-tree` of the two heads |
| AC8 | `node --test` in the repo root | Exit code 0; no existing assertion removed or loosened | Test run, plus the diff of the test files |
| AC9 | PR description | Two before/after pairs and one size per reference text, equal to `wc -c` | Read the PR, compare with `wc -c` |
| AC10 | Implementation record | One line per removed or moved rule with its new place; one line per deleted sentence with its reason | Compare the list with the diff: no deletion is missing from it |
## Decided for you
1. What moves out of the SM skill: (b) the unattended-run details, the release steps and the epic retrospective (each applies only under a condition that is checked first, and most runs never meet it)
   Alternatives: (a) only the unattended-run details (c) nothing, only tighten the wording. Choosing one changes: AC3, AC4, AC5
2. Size target: (a) no target beyond "smaller than today" (a fixed number would push toward dropping rules; the PR shows the real saving)
   Alternatives: (b) a fixed limit, such as 25% smaller for each file. Choosing one changes: AC1, AC2
3. Global rules: (a) tighten in place, move nothing out (cloud sessions are set up with that one file only, so moved text would not reach them)
   Alternatives: (b) also move rarely used sections, such as the GitHub repo setup, and extend the cloud setup to install them. Choosing one changes: AC1, AC6, and the scope, because a setup script changes
4. Tests that check for moved text: (a) they may look in the new place, but every assertion stays (some tests require the unattended details in the skill file itself, so a move is impossible otherwise)
   Alternatives: (b) no test changes, so that section stays where it is. Choosing one changes: AC3, AC8
## Assumptions
- Short unattended notes inside a normal step stay in that step, because they apply at that moment.
- A rule that is in both files stays in both: the SM skill must also work for someone without these personal global rules. Only duplicates within one file are removed.
- Reasons that help an agent apply a rule correctly count as information and stay, in shorter form if possible.
- The contents of PR #123 could not be read from the worktree. Its changed lines must be looked up before the SM skill is edited; if #123 changes a part that should move, that part stays.
- Sizes are measured in bytes, as in the issue. Both base sizes were confirmed in the worktree.
