# #30 next.js: case-insensitive labels and stricter Blocked-by parsing

Two minor points from the #4 review (`work/4/review.md`):
- `next.js` matches label names case-sensitively, while `labels.js` matches them case-insensitively. A repo with an existing `Bug` label gets no `bug` label, so its bugs rank as non-bugs.
- Every `#n` on a line containing "blocked by" counts as a blocker, so `Blocked by #3. See #11` also waits on #11, and `owner/repo#3` is read as the local #3.

**Done when:** label matching is case-insensitive in both scripts, and only the numbers directly after `Blocked by` count, with tests for both.

Found while working on #4.

