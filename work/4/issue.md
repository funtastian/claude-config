# #4 R3 /sm next, label bootstrap, no-sidework issue filing

Blocked by #3

**Goal:** the SM works the GitHub backlog on its own.
- Label bootstrap in any repo (type, sev, prio, status).
- `/sm next`: bugs by severity, then priority, then oldest; skips `blocked` and `needs-you`.
- No sidework: roles return new findings, the SM searches for duplicates and files issues. Status labels and a one-line phase comment on the issue.

**Done when:** `/sm next` picks the right issue from a mixed set, and a finding reported by a role becomes a new issue without a duplicate.
