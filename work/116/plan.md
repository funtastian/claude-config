# Plan #116: Findings become issues mapped to milestones, not fixes along the way
## Goal
Today every Important review finding, including maintainability, smell and lean notes, forces a Dev fix round, and Dev also fixes trivial Minor notes. Findings the SM files get no milestone, even in product repos where every open issue needs one. The owner wants fix rounds only for problems that block the item's acceptance criteria. Everything else becomes an issue, filed under the open milestone that fits.

## Scope
- A fixed definition of a blocking finding: failing checks; an acceptance criterion that is missing, wrong or untested; scope creep; a Critical defect (wrong behavior, data loss, security) in the changed code. Only blocking findings cause `changes-requested` and a Dev fix round.
- Non-blocking findings about the changed code (maintainability, smells, lean) go to the item's out-of-scope list, so the SM files them as issues (step 8).
- Reviewer Minor notes and Tester gaps rated under 7 stay as notes in review.md and test.md. Dev does not fix them and the SM does not file them.
- Each issue the SM files from findings gets a milestone: the current item's milestone if it is open; else the open milestone whose title contains "polish" or "fix"; else none, and the SM's report says so.
- In repos without milestones (tooling repos), filed issues get no milestone. Nothing else changes.
- Follow-ups from the epic retrospective follow the same milestone rule, because they are filed through step 8.

## Out of scope
- Milestones for issues filed by the PO (slice, triage, bootstrap) and for the issue the SM files for a request in words (see Findings).
- Changing the Tester's handling of gaps rated 7 or higher, or the 2-round budget.
- Changing the milestone of an existing issue that a finding matches. The SM keeps commenting "Seen again" on it.
- Creating milestones.

## Findings
- PO slice/triage/bootstrap and the SM's request-in-words filing assign no milestone. In product repos the global rule says every open non-epic issue has one, so these issues break it. File this as a separate issue.

## User stories
1. As the repo owner, I want fix rounds only for problems that block the item's criteria, so that items reach the PR without extra rounds spent on polish.
2. As the repo owner, I want non-blocking findings filed as issues under the fitting milestone, so that they land in my backlog in the right stage and do not get lost.
3. As the repo owner, I want trivial notes left in the phase files, so that my backlog is not flooded with low-value issues.

## Acceptance criteria
- **AC1** When the Reviewer finds a maintainability, smell or lean problem in the changed code that is not a blocking finding, the Reviewer shall list it under Out of scope in review.md and shall not count it toward `changes-requested`.
- **AC2** When checks pass and the change has no blocking finding (failing checks, a criterion missing, wrong or untested, scope creep, a Critical defect in the changed code), the Reviewer shall return `approve`, even if non-blocking findings or Minor notes exist.
- **AC3** When the change has at least one blocking finding, the Reviewer shall return `changes-requested` and list the finding under Findings.
- **AC4** When Dev runs round 2, Dev shall fix only blocking findings (and failing tests or open gaps rated 7+ from test.md), and shall leave Reviewer Minor notes and Tester gaps rated under 7 unfixed.
- **AC5** When the SM files findings in step 8, the SM shall not file Reviewer Minor notes or Tester gaps rated under 7 as issues.
- **AC6** When the SM files a new issue from a finding and the current item has an open milestone, the SM shall assign that milestone to the new issue.
- **AC7** When the SM files a new issue from a finding, the current item has no open milestone, and the repo has an open milestone whose title contains "polish" or "fix", the SM shall assign that milestone.
- **AC8** When the SM files a new issue from a finding in a repo that has open milestones but none matches AC6 or AC7, the SM shall file it without a milestone, and the step 9 report shall name each issue filed without a milestone.
- **AC9** When the SM files a new issue from a finding in a repo that has no milestones, the SM shall file it without a milestone and the report shall add no milestone note.
- **AC10** When the epic retrospective files follow-ups, each follow-up shall go through step 8 and get its milestone by the rules in AC6 to AC9.

| AC | Input | Expected output | Test |
|----|-------|-----------------|------|
| AC1 | Change passes checks and meets all criteria; Reviewer spots duplicated logic in the change | Duplication listed under Out of scope in review.md; no Important entry for it | Repo test suite checks that the Reviewer's severity rules route maintainability, smell and lean problems to Out of scope; walkthrough of the scenario against the Reviewer instructions |
| AC2 | Checks green, every criterion met and tested, 2 Minor notes, 1 smell finding | `VERDICT: approve` | Repo test suite checks the approve rule names the blocking finding list; walkthrough |
| AC3 | One criterion has no test | `VERDICT: changes-requested`, finding listed under Findings | Repo test suite checks that the blocking list includes an untested criterion; walkthrough |
| AC4 | Round 2 with review.md holding 1 blocking finding and 3 Minor notes; test.md with a gap rated 5 | implement.md notes the blocking finding as fixed; no commit touches the Minor notes or the gap rated 5 | Repo test suite checks the Dev round-2 rule no longer says "Minor only if trivial"; walkthrough |
| AC5 | review.md with 2 Minor notes, test.md with gaps rated 3 and 6, empty Out of scope lists | No issue filed | Repo test suite checks that step 8 reads only Findings and Out of scope sections; walkthrough |
| AC6 | Product repo; item in open milestone "M1 paper"; one Out of scope finding | New issue in milestone "M1 paper" | Walkthrough of step 8 against a product repo with milestones; repo test suite checks the milestone rule text in step 8 |
| AC7 | Item has no milestone; open milestones "M2 live" and "Polish and fixes" | New issue in "Polish and fixes" | Walkthrough; repo test suite checks the rule text |
| AC8 | Item has no milestone; only open milestone "M2 live" | Issue filed with no milestone; report line names it as filed without a milestone | Walkthrough; repo test suite checks that step 9 mentions issues without a milestone |
| AC9 | Tooling repo (no milestones); one finding | Issue filed with no milestone; report has no milestone note | Walkthrough on claude-config |
| AC10 | Epic retro with one follow-up; the triggering merged item's milestone is open | Follow-up issue in that milestone | Repo test suite checks the retro step still files through step 8; walkthrough |

## Assumptions
- The "polish" / "fix" title match ignores case. If several open milestones match, the SM picks the oldest (lowest milestone number).
- In the epic retrospective, the "current item" is the merged child whose housekeeping triggered the retro. Epics themselves have no milestone.
- The Tester keeps adding tests for gaps rated 7+ and keeps failing when one stays open or a test fails. A failing test counts as a failing check, so it blocks.
- Pre-existing problems outside the change still go to Out of scope as today. They are filed with the same milestone rule.
- The step 9 report stays within its 5-line limit. The note on issues filed without a milestone goes on the "issues filed" line.
- Wording follows the owner's lean request: the smallest change to the existing rules, no new sections where a clause will do.

## Knowledge candidates
- Blocking finding: a failing check, an acceptance criterion missing, wrong or untested, scope creep, or a Critical defect (wrong behavior, data loss, security) in the changed code. Only these cause a fix round (seen: owner's answers on #116).
- Fix round: Dev round 2, driven by test.md or review.md. It shares a 2-round budget with the other source, and a third need parks the item (seen: SM skill steps 4b and 5).
- Filing findings (step 8): the SM turns Findings and Out of scope entries into issues or "Seen again" comments, without asking (seen: SM skill step 8).

## Answers
1. What blocks -> failing checks; an acceptance criterion missing, wrong or untested; scope creep; Critical defects in the changed code. Everything else becomes an issue, not a fix round.
2. Minor notes and Tester gaps under 7 -> stay as notes in review.md/test.md; Dev stops fixing them; not filed.
3. Milestone -> current item's milestone if open; else the open milestone whose title contains "polish" or "fix"; else none, and the SM's report says so. Repos without milestones: none.
4. Scope -> only findings issues and epic-retro follow-ups. Milestones for PO and SM request-in-words issues go under Findings as a separate issue.
