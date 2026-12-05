# Plan #4: `/roles:sm next` and label bootstrap

**Goal:** the SM picks the next issue by itself, deterministically and cheaply, and sets up the labels it needs in any repo.
Already done (no work): filing out-of-scope findings with a duplicate check (SM step 8; shown in the #18 run, which filed #19–#21 and commented on an existing issue instead of filing a duplicate).

## Decisions (user, round 1)
- Selection is a tested Node script; only its one output line enters the context.
- Order: bugs by severity, then `prio:` (missing = 3), then oldest. Skip `blocked`, `needs-you`, `in-progress`, and issues whose `Blocked by #n` points to an open issue.
- Label bootstrap is a script the SM runs automatically.
- Empty backlog prints exactly `BACKLOG EMPTY` (the ralph-loop completion promise for #9).

## Acceptance criteria (pass/fail)
1. Given open issues of mixed type, severity, priority and age, when `next.js <owner/repo>` runs, then it prints the first one by: bugs before others, bugs by `sev:1` < `sev:2` < `sev:3` (no sev = 3), then `prio:1` < `prio:2` < `prio:3` (no prio = 3), then oldest `created_at`. Output: `#<n> <type> <sev/prio labels> — <title>`.
2. Given issues labeled `blocked`, `needs-you` or `in-progress`, when `next.js` runs, then none of them is printed.
3. Given an issue whose body has `Blocked by #a, #b`, when any referenced issue is still open, then it is skipped; when all are closed, it is eligible.
4. Given pull requests in the issues API response, then they are never picked.
5. Given no eligible issue, then `next.js` prints exactly `BACKLOG EMPTY` and exits 0.
6. Given a repo missing some standard labels, when `labels.js <owner/repo>` runs, then exactly the missing ones are created and existing ones are not changed; a second run creates nothing.
7. Given `/roles:sm next`, then the SM runs `next.js` and continues with the printed issue, or reports `BACKLOG EMPTY` and stops. Given any `/roles:sm` run in a repo without the standard labels, then the SM runs `labels.js` before touching labels.
8. Both scripts call GitHub only via `gh api` (REST), have no dependencies, and are tested with `node --test` without network access (the gh call is injected).

## Approach
- Pure functions (`pickNext(issues)`, `missingLabels(existing)`) plus a thin CLI around an injectable `gh` runner. Tests cover the pure functions and the CLI with a fake runner.
- `Blocked by` resolution uses the same open-issues list (one paginated call), no extra requests: a reference is open if its number is in that list.
- Scripts live in the skill folder (`roles/sm/skills/sm/scripts/`), so the SM finds them through its base directory on the PC and in the cloud.
- Standard labels: `story`, `bug`, `chore`, `sev:1-3`, `prio:1-3`, `ready`, `in-progress`, `blocked`, `needs-you`, with the colors used in claude-config.

## Tasks
1. `scripts/next.js` + `scripts/next.test.js` (criteria 1–5, 8).
2. `scripts/labels.js` + `scripts/labels.test.js` (criteria 6, 8).
3. `SKILL.md`: `next` argument, label check in the preconditions (criterion 7).
4. `roles/.claude-plugin/plugin.json`: version 0.4.0 so synced installs update.
