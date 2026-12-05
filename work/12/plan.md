# Plan #12: R11 Token budget per lane

## Goal
Nobody knows today what a lane S, M or L item should cost in tokens per role, so an overspending role goes unnoticed. This item writes down a budget per lane and role, based on the token counts already measured in this backlog run. It also trims the role that costs far more than the others, and makes the SM record each dispatch's tokens so the next item of each lane shows whether the budget holds.

## Scope
- A budget table in the roles plugin's README (`roles/README.md`, the place the issue names). It has one block per lane (S, M, L) and one row per role that lane dispatches. Each row gives a budget in tokens per dispatch and the expected number of dispatches.
- Each budget names its basis: the measured native-agent figures and items it rests on, or "estimate" where no native figure exists yet. Runs by general-purpose stand-ins do not count as a role's cost.
- The README says where the figures come from: the SM reads each dispatch's token count from the harness's task notification, because `/usage` is not available to subagents.
- The SM records every role dispatch of a lane S, M or L item in that item's status log: role, round and tokens. If a dispatch is over its budget, the SM marks that line and names the role in its end-of-item report.
- Trim: a role whose typical dispatch is well above the other roles' gets shorter agent and reference files, so each run reads fewer words. Its behavior does not change. On the data so far this is the Architect (see Assumptions).
- Rerun check: after the merge, the next item in each lane stays within budget for every role, going by the SM's status log.

## Out of scope
- Lane XS. The SM does that work itself, with no role dispatches.
- Token use of the main (SM) session per item. The existing growth measurement already covers it.
- OpenTelemetry or any other automatic token collection.
- Blocking or stopping a dispatch that goes over budget. Over-budget dispatches are only flagged.
- Trimming roles that are not well above the others, and lowering token use by changing what a role reads in the code under work.

## User stories
1. As the user, I want a per-lane, per-role token budget, so that I know what an item should cost before I start it.
2. As the user, I want each item's status log to show tokens per dispatch against the budget, so that I can spot a role that overspends without counting by hand.
3. As the user, I want the most expensive role trimmed, so that lane L items cost less without behaving differently.

## Acceptance criteria
- **AC1** Given the roles plugin's README, when it is opened, then it contains a budget table with a block for each of lanes S, M and L. Lane S lists Dev and Reviewer. Lane M lists BA, Dev, Tester and Reviewer. Lane L lists BA, Explorer, Architect, Dev, Tester and Reviewer. Every row has a budget in tokens per dispatch and an expected dispatch count.
- **AC2** Given the budget table and the SM skill, when each row's expected dispatch count is compared with the round and re-dispatch limits in the SM skill, then each count (a minimum and a maximum) matches what the SM skill allows for that role in that lane.
- **AC3** Given the budget table and the measured figures (native agents only: Dev 23–51K, Reviewer 29–46K plus one 94K security review, BA 23–30K, Tester 23K, Architect 143K in lane L), when each row is checked, then (a) its budget is at least the highest native figure measured for that role in that lane, (b) it names its basis (items and figures, or "estimate"), and (c) no row uses a stand-in figure (65–95K, or lane L's BA 98K and Explorer 72K) as its basis.
- **AC4** Given the roles plugin's README, when the budget section is read, then it states that the SM takes the figures from each dispatch's task notification, that `/usage` is not available to subagents, and that the rerun check is the next item of each lane staying within budget.
- **AC5** Given the SM skill, when a reader follows it through a lane S, M or L item, then after every role dispatch it tells the SM to add a line to the status log with the role, the round and the dispatch's token count.
- **AC6** Given the SM skill, when a dispatch's token count is above its budget in the table, then the skill tells the SM to mark that status log line as over budget and to name the role in its end-of-item report.
- **AC7** Given the Architect's agent file and its reference files, when their combined character count is compared with the same files at the base commit, then it is lower.
- **AC8** Given the trimmed Architect, when its files are read, then its inputs, modes, design.md sections and return lines are the same as at the base commit, and the repo's full test suite passes (including the 12,000-character agent cap).
- **AC9** Given this change is merged and the next item in each of lanes S, M and L has run, when that item's status log is read, then every role dispatch has a token line and none is marked over budget. (Checked by the user from the SM's status log after the merge; this is the issue's "no role exceeds it on a rerun".)

## Assumptions
- "Well above" means the role's typical (median) native dispatch is more than twice the typical dispatch of the other roles. Lane L has native data only for the Architect, so the Architect (143K) is compared with the native figures from lanes S and M (23–51K). That makes it the trim target. No role in lanes S or M qualifies, and a single outlier (the 94K security review) does not count as typical.
- The trim target is fewer characters in the Architect's own files, as the SM's answer defines it. Most of the Architect's 143K probably comes from reading the code under work (guard.js), so the trim may save little. Changing what the Architect reads in the code is out of scope.
- Lane L rows without native data (BA, Explorer, Dev, Tester, Reviewer) get an "estimate" budget based on the native lane M figures for the same role. Lane L's Reviewer budget allows for a security review (at least the 94K measured), because security-sensitive items go to lane L. The rerun (AC9) confirms or corrects these.
- #18 (lane L) is still in progress. If it finishes with native figures before the Dev writes the table, those figures replace the matching estimates.
- The 4 review rounds of #9 date from before the current 2-round limit. They count as measurements per dispatch, not as the expected dispatch count.
- AC9 can only be checked after the merge, because it needs the SM's new logging. #12 is reviewed on AC1–AC8. AC9 is the user's follow-up, and if a role goes over budget there, that becomes a new issue (trim or re-budget) instead of reopening #12.
- Budgets are rounded up to the next 10K tokens.

## Answers
- Where do the figures come from? -> The harness's task notifications, recorded by the SM; `/usage` is not available to subagents. Native plugin agents: Dev 23–51K, Reviewer 29–46K (one security review 94K), BA 23–30K, Tester 23K, Architect 143K (lane L). Stand-ins (65–95K) do not count.
- Which items were measured? -> S: #29, #30, #31. M: #15 (BA ×2, Dev, Tester, Reviewer) and #9 (4 review rounds). L: #18 in progress (BA 98K stand-in, Explorer 72K stand-in, Architect 143K native).
- What is in the table? -> In the roles plugin's README: per lane and role, a budget in tokens per dispatch and the expected dispatch count.
- What is the rerun? -> The next item of each lane stays within budget, recorded by the SM.
- What does "trim" mean? -> If one role's dispatch is well above the others for the same lane, shorten its agent or reference files without changing behavior; agent files stay under the existing 12,000-character cap.
