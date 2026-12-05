# #38 SM resume rules for planned items and answered needs-you questions

The SM skill has no resume rule for:
- an item whose `work/<n>/plan.md` already exists (skip the BA, go to the checkpoint or the next step), and
- an item stopped unattended with `needs-you` after BA questions: how the SM collects the user's answers (e.g. from the latest issue comment by the repo owner) and re-dispatches the BA with ANSWERS.

**Done when:** SKILL.md states both rules, and resuming a `needs-you` item with answered questions continues without asking again.

Found while working on #5.

