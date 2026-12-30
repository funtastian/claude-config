# Plan #126: Add a text-only lane: BA, Dev, Reviewer
## Goal
A change to rules, prompts, skills or docs that needs a plan, or must keep every rule of a large rule set, runs in lane L today. For #124 that cost about 468K tokens; Explorer, Architect and Tester took 215K of it, and Tester and Reviewer did the same comparison twice.
Outcome: such items run in a new lane T (text): BA → Dev → Reviewer, and the Reviewer checks that no rule was lost or changed by accident.
## Scope
- Lane T in the conductor: start, role order, resume, fix rounds, objections, finish.
- The SM skill says when to pick lane T, and that security-sensitive rules go to lane L.
- The Reviewer compares old and new text rule by rule in lane T.
- The merge gate knows lane T: it asks for no Tester report, and holds when the change is not text only.
- Token budgets for lane T, and lane T in the item's log.
## Out of scope
- Lane L stays as it is: no merging of BA, Explorer and Architect.
- Lanes XS, S and M stay as they are.
- Switching the lane of an item that has already started.
- An automatic check for security-sensitive wording in text files.
## Findings
- In #124 three lane L roles ran over budget (BA 71K of 40K, Explorer 64K of 60K, Tester 71K of 30K). The budget notes ask for a new issue in that case (trim or re-budget); without one, OVER BUDGET stops meaning anything.
## User stories
1. As the user, I want text-only changes to skip the Explorer, Architect and Tester, so that they cost fewer tokens.
2. As the user, I want one role to compare the old and new rules, so that a rewrite does not silently drop or change a rule.
## Acceptance criteria
- **AC1** When an item is started in lane T, the conductor shall dispatch BA, then Dev, then Reviewer, and no other role, before it reports the item as ready to finish.
- **AC2** When a parked lane T item is started again, the conductor shall dispatch the role it was parked at, with the user's answers.
- **AC3** When the Reviewer requests changes in lane T, the conductor shall send the item to the Dev and then back to the Reviewer once, and park it at the second request.
- **AC4** When the user objects to the plan of a lane T item, the conductor shall dispatch the BA to revise the plan, then the Dev, then the Reviewer.
- **AC5** When the SM picks a lane for a change that is text only (in tests at most where an assertion looks) and does not fit lane XS or S, the SM skill shall name lane T, except when the change adds, removes, moves or rewords a security-sensitive rule (guards, auth, permissions, secrets): then it shall name lane L.
- **AC6** When the Reviewer is dispatched in lane T, its instructions shall tell it to compare old and new text rule by rule, to report every rule that is missing, weaker or stricter, and to request changes for each such difference the spec does not ask for.
- **AC7** When a lane T pull request changes only text files and tests and has an approving review, the merge gate shall not hold it for having a plan or for lacking a Tester report.
- **AC8** When a lane T pull request changes a file that is neither text, a test nor a work record, the merge gate shall hold it and name that file.
- **AC9** When a role in lane T uses more tokens than its lane T budget, the conductor shall mark that dispatch OVER BUDGET, and the item's log shall show lane T.
- **AC10** When the full test suite runs, the repo shall report 0 failures, with the existing expectations for lanes XS, S, M and L unchanged.

| AC | Input | Expected output | Test |
|----|-------|-----------------|------|
| AC1 | start in lane T; BA done, Dev done, Reviewer approves | `NEXT roles:ba`, `NEXT roles:dev`, `NEXT roles:reviewer`, `FINISH` | conductor test |
| AC2 | lane T item parked at the Dev's questions, user adds `approved`, start again | `NEXT roles:dev` with `ANSWERS: Follow every recommendation.` | conductor test |
| AC3 | Reviewer returns `changes-requested` twice | first: `NEXT roles:dev` round 2, then `NEXT roles:reviewer`; second: `PARKED` | conductor test |
| AC4 | objection `2b` after the Dev is done | `NEXT roles:ba` with `MODE: revise`, then `NEXT roles:dev`, then `NEXT roles:reviewer` | conductor test |
| AC5 | (a) a large rule set split over two files, no security rule touched; (b) the same, but a permission rule is reworded | (a) lane T; (b) lane L; no other line of the lane rules contradicts this | structure test for the lane T rule and the exception; read the lane section |
| AC6 | Reviewer dispatch in lane T, and one in lane S | lane T: the prompt names lane T, and the Reviewer's instructions for lane T hold the comparison, the three kinds of difference and the verdict rule; lane S: no comparison asked | conductor test for the prompt, structure test for the instructions |
| AC7 | lane T, a changed `.md` file, a changed test, a plan, an approving review, green CI, issue labeled `chore`, auto-merge on | `MERGED <sha>` | merge gate test |
| AC8 | as AC7, plus a changed source file | `HOLD` with a reason that names the source file | merge gate test |
| AC9 | lane T Dev returns with 200K tokens | the status line ends in `OVER BUDGET`; the item's log has lane `T` and lists that dispatch | conductor test; structure test for the lane T budget table (BA, Dev, Reviewer) |
| AC10 | `node --test` in the repo root | 0 failed | `node --test` |
## Decided for you
1. Which text changes go to lane T: (a) only those that do not fit XS or S, so T replaces M and L for text (a typo or a small, clear text edit stays cheaper without a BA, and you asked to keep XS and S as they are)
   Alternatives: (b) every text change except lane XS, so small edits also get a plan and the comparison. Choosing it changes: AC5
2. What counts as security-sensitive: (a) the change itself adds, removes, moves or rewords such a rule (a file that only contains one elsewhere does not force lane L, or nearly every rules file would)
   Alternatives: (b) any change to a file that contains such a rule. Choosing it changes: AC5
3. What a rule difference does to the verdict: (a) a missing, weaker or stricter rule blocks when the spec does not ask for it, and is only listed when it does (no other role checks this in lane T)
   Alternatives: (b) always listed, never blocking. Choosing it changes: AC6
4. Item in lane T that changes more than text: (a) the merge gate holds the pull request for you (no Tester looked at that code; a hold is easy to lift, a wrong merge is not)
   Alternatives: (b) trust the SM's lane choice and check nothing. Choosing it changes: AC8 is dropped
5. Name of the lane: (a) `T`, for text (one letter, like the others)
   Alternatives: (b) `text`. Choosing it changes: the name in all criteria
## Assumptions
- Budgets for lane T come from #124, rounded up to the next 10K: BA 80K (71K), Dev 80K (78K), Reviewer 70K (64K). They are estimates from one lane L item; budgets only flag, they never stop a role.
- "Text" in the merge gate is what it already treats as text files; prompt text inside a source file counts as code.
- "Tests at most where an assertion looks" is a rule for picking the lane. The merge gate does not judge it; the Reviewer sees weakened tests in its normal review.
- A repo that asks for proof from the running app does not get that question in lane T: there is no Tester, as in lane S.
- Pull requests that change this repo's own rules and prompts stay held as kitchen rules, as today.
- Discovery and bug items work in lane T as in lane M.
- Existing texts that list the lanes are updated where lane T makes them wrong.
