# #18 Guard hook denies harmless commands that only mention a dangerous pattern

Blocked by #7

`hooks/guard.js` matches its deny patterns anywhere in the command text, so commands that only *mention* a dangerous pattern are blocked.

**Repro** (pipe a Bash tool call into `node hooks/guard.js`):

| Command | Expected | Actual |
|---|---|---|
| a heredoc whose body is the text "never run rm -rf / on a server" | allow | deny |
| `echo` with that text in quotes | allow | deny |
| `grep -n` searching for the pattern in quotes | allow | deny |
| the bare recursive force delete of `/` | deny | deny |

Twice while building #3, this blocked work: a test script that contained the pattern as a string, and filing this issue with `gh issue create --body "..."`.

**Expected behavior**
- A deny pattern counts only where it is a command that will run: the start of a command segment (start of line, or after `;`, `&&`, `||`, `|`, `$(`, a backtick).
- Text inside heredoc bodies and inside quoted arguments of *other* commands is ignored.
- Every real command denied or asked about today keeps that decision, including quoted targets such as `rm -rf "/"`.
- The repo has no guard tests yet: add a committed test file (Node's built-in `node --test`, no dependencies) covering the four repro rows plus today's deny and ask rules.


