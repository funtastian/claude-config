# Plan #98: Human-step flag: mark items only the user can finish, unattended runs skip them

## Goal
An unattended run picks items with `next` and parks them when it reaches a point nobody can answer. Items that contain a step only the user can do (for example entering a secret) get started and then parked half-done, which wastes the pass. Such items get a label when filed, and unattended runs leave them for the user. Attended runs still pick them.

## Scope
- A standard label marks an item that has a step only the user can do; the label setup creates it when it is missing.
- In an unattended run, `next` never picks an item carrying that label.
- In an attended run, `next` picks a labelled item as before.
- The PO ready checklist says when to set the label.
- The SM skill's description of what `next` skips names the label and that it applies to unattended runs only.

## Out of scope
- Listing skipped labelled items in the end-of-run summary.
- Setting the label automatically, or removing it once the user's step is done.
- Any change to how parking or the other skipped labels work.

## Findings
- The SM files requests in words (step 1a) with `ready` directly, without the PO ready checklist, so items it files never get the new label unless someone adds it by hand; matters because those items can still be parked half-done.

## User stories
1. As the user, I want items that need my hands to be marked when filed, so that an unattended run does not start them and park them half-done.
2. As the user in an attended run, I want `next` to still offer marked items, so that I can do them while I am present.

## Acceptance criteria
- **AC1** Given a repo without the `human-step` label, when the label setup runs, then it creates `human-step` and lists it among the created labels; run again, it does not create it a second time.
- **AC2** Given open items where the highest-ranked one carries `human-step`, when `next` runs for an unattended run, then it prints the highest-ranked item without that label.
- **AC3** Given open items where every eligible item carries `human-step`, when `next` runs for an unattended run, then it prints `BACKLOG EMPTY`.
- **AC4** Given open items where the highest-ranked one carries `human-step`, when `next` runs for an attended run, then it prints that item.
- **AC5** Given the PO ready checklist, when it is read, then it names the `human-step` label, says to set it when the item contains a step only the user can do, and gives at least one example of such a step.
- **AC6** Given the SM skill, when its description of what `next` skips is read, then it names `human-step` as skipped in unattended runs only.
- **AC7** Given the existing `next` test suite, when it runs, then it passes, including tests for AC2, AC3 and AC4.

## Assumptions
- Label name is `human-step` (matches the issue title). Overrule by naming another.
- A "step only the user can do" means work needing the user's own access or hands: entering secrets or credentials, logging into an external account, paying, using physical hardware, a manual check on a device. Decisions and approvals do not count: the run already parks at those checkpoints.
- The label does not replace `ready`; a labelled item can be ready.
- Attended runs pick labelled items normally (the issue only asks unattended runs to skip them).

## Knowledge candidates
- Unattended run: an SM run started with `next unattended` or by a ralph-loop; nobody answers, so it never asks, waits or merges (seen: SM skill, Unattended runs).
- Park: remove `in-progress`/`ready`, add `needs-you`, comment what the user must do, log it in the run file, end the pass (seen: SM skill, Unattended runs).
- Ready checklist: the six conditions an issue must meet before the PO adds `ready` (seen: PO ready checklist).
