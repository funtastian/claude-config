# Plan #10: R9 Knowledge candidates into CONTEXT.md

## Goal
Each project should get smarter with every item. Today, what roles learn about a project's terms and rules is lost once the item ends. Roles will note knowledge candidates as they work. Once per item the user decides which ones go into the project's CONTEXT.md, and every later item's roles read it.

## Scope
- BA, Architect, Dev, Tester and Reviewer note knowledge candidates in their phase file under `## Knowledge candidates`, without asking the user. Each candidate has a term or rule, a one-line definition and where it was seen. Explorer and PO note none.
- Once per item, after the Reviewer approves and before the PR is opened, the SM collects the candidates. It removes duplicates, skips any already in CONTEXT.md, takes at most 5 and asks the user to accept, keep or reject each one in a single numbered question.
- Accepted candidates are appended to CONTEXT.md at the repo root in the domain-modeling glossary format the Architect role already uses. They are committed on the item branch, so they ship with the PR.
- Kept candidates stay only in their phase file. Rejected candidates are dropped.
- Unattended runs: no question and no park. All candidates are kept and listed in a comment on the issue.
- BA, Architect, Explorer, Tester and Reviewer read CONTEXT.md if it exists, as Dev already does.
- Done-when check: the SM runs the flow live on a later item.

## Out of scope
- Explorer and PO noting candidates.
- Editing or removing existing CONTEXT.md entries; this item only appends.
- Turning kept candidates into CONTEXT.md entries later, or showing them again on later items.
- A candidate review for lane XS items (no Reviewer approval happens there).
- Changing what the Architect's design does beyond noting candidates.

## User stories
1. As the user, I want roles to note project terms and rules as they meet them, so that knowledge isn't lost when an item ends.
2. As the user, I want to decide once per item, in one question, which candidates become project knowledge, so that CONTEXT.md holds only what I approved.
3. As a role on a later item, I want to read CONTEXT.md, so that I use the project's own words and rules from the start.
4. As the user running unattended, I want candidates kept and listed on the issue rather than blocking the run, so that I can review them later.

## Acceptance criteria
- **AC1** Given the instructions for BA, Architect, Dev, Tester and Reviewer, when each is checked, then each tells the role to write a `## Knowledge candidates` section in its phase file. Each entry has a term or rule, a one-line definition and where it was seen, and the role does not ask the user about it. The Explorer and PO instructions have no such section.
- **AC2** Given the instructions for BA, Architect, Explorer, Tester, Reviewer and Dev, when each is checked, then each tells the role to read CONTEXT.md if it exists.
- **AC3** Given an attended item whose phase files hold at least one candidate, when the Reviewer returns `approve`, then before the PR is opened the user gets exactly one numbered question. It lists each candidate with its term or rule, definition and where it was seen, and asks accept, keep or reject for each. No such question comes after `changes-requested` or when the item is parked.
- **AC4** Given phase files that note the same term twice and also a term already in CONTEXT.md, when the question is shown, then the duplicate appears once and the existing term does not appear. Given more than 5 unique new candidates, then the question shows exactly 5.
- **AC5** Given the user accepts a candidate, when the PR is opened, then the PR diff adds that entry to CONTEXT.md at the repo root in the glossary format (`**Term**: definition`, with an optional `_Avoid_:` line). If CONTEXT.md did not exist, the PR creates it.
- **AC6** Given the user keeps one candidate and rejects another, when the PR is opened, then neither appears in CONTEXT.md and the kept one is still in its phase file. Given no candidate is accepted, then the PR does not change CONTEXT.md.
- **AC7** Given an approved item whose phase files hold no new candidates (none noted, or all already in CONTEXT.md), when the SM hands over, then no candidate question is asked and the PR opens as before.
- **AC8** Given an unattended run where an approved item has candidates, when the SM hands over, then no question is asked and the item is not parked. The PR opens without changing CONTEXT.md, and the issue has a comment listing every candidate shown as kept, each with its term or rule, definition and where it was seen.
- **AC9** Given a later item run live by the SM, when the user accepts at least one candidate, then that item's PR shows the entry in CONTEXT.md.
- **AC10** Given CONTEXT.md with that entry is on the default branch, when the next item is worked, then the session transcript shows each dispatched BA, Architect, Explorer, Dev, Tester and Reviewer reading CONTEXT.md.

## Assumptions
- The SM, not the Reviewer as the issue says, collects candidates and asks the question (SM answer).
- "Read by the next item's roles" applies once the PR that adds the entry is merged, because new items start from the default branch.
- Duplicates are matched by term or rule name, ignoring case. A candidate already in CONTEXT.md is one whose term already has an entry there.
- If there are more than 5 new candidates, the first 5 are shown in role order: BA, Architect, Dev, Tester, Reviewer. The rest count as kept.
- In the user's reply, any candidate not mentioned counts as kept. A plain "yes" keeps all.
- A rule is written to CONTEXT.md in the same glossary format, with a short bold name and the rule as its definition.
- The Architect's existing terms for CONTEXT.md count as its knowledge candidates. It does not keep a second, separate list.
- In lane S, only Dev and Reviewer phase files exist, so only their candidates are collected. In lane XS there is no review step.
- Attended keep and reject decisions are not commented on the issue. Only the unattended run posts the comment.

## Answers
- Who notes candidates -> BA, Architect, Dev, Tester, Reviewer, under `## Knowledge candidates` in their phase file (term or rule, one-line definition, where seen). Explorer and PO don't.
- When and who asks -> once per item, after Reviewer approval and before the PR. The SM shows up to 5 (deduplicated, none already in CONTEXT.md) in one numbered question: accept, keep or reject.
- Unattended -> keep all, comment them on the issue.
- Accepted -> appended to CONTEXT.md at the repo root in the domain-modeling glossary format, committed on the item branch. Kept -> phase file only. Rejected -> dropped.
- Who reads CONTEXT.md -> Dev (already), plus BA, Architect, Explorer, Tester, Reviewer if present.
- Done-when check -> SM runs it live on a later item.
