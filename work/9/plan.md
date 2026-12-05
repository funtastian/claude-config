# Plan #9: R8 Unattended runs: ralph-loop over /sm next

## Goal
The user wants to hand the SM a backlog and walk away: the SM works item after item with no one to ask, parks every item that needs the user as `needs-you` with a comment saying why, and leaves all merges to the user at the end. We also need to know whether one long main session stays affordable per item, or whether a fresh-session loop is needed instead.

## Scope
- Unattended run: `/ralph-loop:ralph-loop "/sm next" --max-iterations N --completion-promise "BACKLOG EMPTY"` works an item per pass and ends by itself when `next` reports `BACKLOG EMPTY`.
- Every point where the SM would ask or wait for the user becomes, in an unattended run: label `needs-you`, an issue comment saying what is needed, move on to the next item. Points: BA questions, plan checkpoint, discovery options, Dev blocked, Dev handback, Tester fail after round 2, Reviewer changes-requested after round 2, and release stages where they exist.
- Attended runs (`/sm #<n>` or `/sm next` without the loop) keep asking the user as today.
- Merges stay with the user: PRs stay open, and the run ends with one list of opened PRs and parked items.
- The max-iterations cap is respected.
- Acceptance run on a throwaway test repo: 3 workable items plus 1 deliberately ambiguous item.
- Token growth per item measured from the run's session transcript and noted on #9; a follow-up issue for a fresh-session loop script is filed if growth is notable.
- The user can find the exact start command and what to expect at the end in the harness's user-facing docs.

## Out of scope
- Building the fresh-session loop script itself (only the follow-up issue).
- Merging, auto-merge, or resuming parked items automatically once the user answers.
- Changing which items `next` picks or skips.
- Running the acceptance run on claude-config itself.
- Release stages that do not exist yet in the SM.

## User stories
1. As the user, I want to start one command and let the SM work through my backlog, so that I come back to finished PRs instead of babysitting each item.
2. As the user, I want items that need me parked with a clear comment, so that one unclear item does not stall the whole run.
3. As the user, I want one end-of-run list of PRs and parked items, so that I can review and merge in one batch.
4. As the maintainer, I want the per-item token growth measured, so that I know whether one long session is good enough.

## Acceptance criteria
- **AC1** Given a throwaway test repo whose backlog holds 3 clear, small, pickable items, when the user starts the unattended loop with `--max-iterations` of at least 5 and `--completion-promise "BACKLOG EMPTY"`, then each of the 3 items ends with an open PR linked on the issue, and the loop ends on its own with `BACKLOG EMPTY` before reaching the cap, with no prompt to the user during the run.
- **AC2** Given the same backlog plus 1 deliberately ambiguous item, when the loop reaches that item, then it ends with label `needs-you`, an issue comment listing the open questions each with a recommended answer, no PR, and the loop goes on to the remaining items.
- **AC3** Given the SM's instructions, when each ask-or-wait point listed under Scope is checked, then each one states the unattended outcome: label `needs-you`, a comment naming what is needed (questions, criteria, options, reason, failing tests or open findings), and continue with the next item.
- **AC4** Given an attended run (`/sm #<n>` without the loop), when an ask point is reached (for example BA questions or the plan checkpoint), then the SM asks the user in chat and waits, as before this change.
- **AC5** Given an unattended run ends with `BACKLOG EMPTY`, then its final output lists every PR opened in the run (link + issue number) and every item parked as `needs-you` in the run (issue number + one-line reason), and every listed PR is still open and unmerged.
- **AC6** Given a test backlog with more pickable items than `--max-iterations`, when the loop runs, then it stops after at most N passes and the items it never reached keep their labels unchanged.
- **AC7** Given the acceptance run is over, then claude-config shows no labels, comments, branches or PRs created by that run; all of them are on the throwaway test repo.
- **AC8** Given the acceptance run's session transcript, then a comment on #9 states the input tokens at the start of each item and the growth per item, plus the verdict "notable" or "not notable" against the threshold under Assumptions.
- **AC9** Given the verdict in AC8 is "notable", then an open follow-up issue for a fresh-session loop script exists and is linked from that comment; given "not notable", the comment says no follow-up is needed.
- **AC10** Given the harness's user-facing docs, when the user looks up unattended runs, then they find the exact start command, what `needs-you` means for them, and that merges are left to them.

## Assumptions
- "Notable" token growth means more than 25k input tokens added per item on average, or a projected 10-item run that would pass half the model's context window. The user can overrule the number.
- An item is "parked" when it ends the pass with `needs-you`; the SM does not come back to it in the same run (next already skips `needs-you`).
- A PR handed over for merge also carries `needs-you` (current SM behavior); the end-of-run list keeps "PR opened" and "parked" apart so the user can tell them apart.
- The throwaway test repo is created for the acceptance run and may be deleted after; the user decides on deletion.
- If the acceptance run is started headless (`claude -p`), role models are given as full model ids (for example `claude-haiku-5-5`), not aliases (#17).
- Release stages are covered by AC3 only once they exist in the SM; until then that point is not checked.
- The 3 workable items are small enough for lanes XS or S, since lanes M and L park at the plan checkpoint in an unattended run.

## Answers
- Loop mechanism -> ralph-loop plugin, re-feeds the same prompt until the promise text or N is reached.
- Unattended asks -> `needs-you` + issue comment + move on; merging stays with the user, PRs listed at the end.
- Empty backlog -> next.js already prints `BACKLOG EMPTY` and skips needs-you/in-progress/blocked/epic.
- Headless model ids -> full ids, not aliases (#17).
- Acceptance run location -> throwaway test repo, never claude-config.
- Token growth -> measured from the session transcript, input tokens at each item's start.
