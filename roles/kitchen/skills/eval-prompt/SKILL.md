---
name: eval-prompt
description: Test a changed role prompt or skill blind against the old version on real past items before adopting it. Use for /roles:eval-prompt.
disable-model-invocation: true
---
<!-- Adapted from cursor/plugins (pstack, eval playbook), MIT, (c) 2026 Lauren Tan. See roles/THIRD_PARTY.md. -->

# Evaluate a prompt change

Answers one question: is the new version of this prompt better than the old one, or only different? For changes that can alter what a role decides. Skip it for typos, renames and mechanical edits.

## 1. Fix the rules first
Write these to `work/<n>/eval.md` (in a tasting: a file outside the clone) before any run, and do not change them afterwards:
- **Versions:** the old text (from the default branch) and the new one. One change at a time.
- **Tasks:** the items listed as `tastingSet` in the repo's `.kitchen.json` (one small, one medium, one hard), else 2 to 3 closed items from a real repo, each checked out at its original base commit, where the right result is known from what was merged. One of them should be unaffected by the change, to catch side effects.
- **Checks:** what a script can decide (tests pass, files touched, required sections, tokens used). For the rest, use at most 4 scorers from `../../../tasting/scorers.md`, the failing one first.
- **Adopt if:** the result that would make you merge, for example "no check worse, and at least one better in both tasks".

## 2. Mind the budget
One run costs about as much as that role's dispatch in the plugin's `README.md` (three folders above this file). Runs = versions × tasks × 2 repeats, plus one judge; for a fix from `/roles:tasting`, 1 repeat, no question and no wait: the total must fit in what is left of its budget, and is added to the fix's tokens. Otherwise, attended: state the estimated total and wait for the user's yes. Unattended: do not run it; park with the estimate. Stop early if the user's usage window is getting tight, and report what is there as incomplete.

## 3. Run blind
- Each run gets its own scratch worktree and a fresh agent with the same model and effort. Nothing it sees says that this is a test: no `eval`, `test`, `old`, `new` or `compare` in folder names or the prompt, and no hint that other runs exist.
- It must not see the merged solution: remove the remote and later history from its copy.
- Never push, open a PR or comment from a run.

## 4. Judge
- Scripted checks first. If they settle it, skip the judge.
- Otherwise one judge that did none of the work gets the outputs as A and B, in both orders. A verdict that flips with the order is a tie.
- Check in the transcript, not in the agent's own report, that each run really read its version.
- Read every output yourself. If you disagree with the judge, say so.

## 5. Report
In eval.md: a table of checks per run, the spread between repeats, the judge's verdict, and **adopt**, **trim** or **reject**. A gap no bigger than the spread between repeats is "no difference shown", and then the shorter prompt wins. The user decides; a prompt change is always held by the merge gate.
