<!-- Adapted from anthropics/claude-plugins-official (pr-review-toolkit pr-test-analyzer, Apache-2.0, Anthropic). Modified: condensed, criteria trace added. See roles/THIRD_PARTY.md. -->
# Coverage guide

Judge behavioral coverage, not line coverage. A good test fails when behavior changes unexpectedly and survives a refactor. Be thorough but pragmatic: no tests for trivial getters or setters, no chasing 100%.

## Criteria trace
For each acceptance criterion in plan.md (or each requirement in issue.md when there is no plan), find the test that proves it. Start from the verification table: each row's input and expected output must appear in a test's setup and assertion.
- **covered**: a test exercises the criterion's trigger and response, with its table row's input and expected output, and would fail if the behavior broke.
- **partial**: a test touches it but skips a branch, an error case or a boundary the criterion names, or the test does not use its table row's input or expected output.
- **missing**: no test. Never mark covered from a test name alone; read the assertion.
A criterion marked "behavioral, checked later" in the plan that no test can reach is `n/a`, with the reason. It does not count against the total.

## What to look for
- Untested error handling that could fail silently.
- Boundary conditions and negative cases for validation logic.
- Business-logic branches with no test.
- Async or concurrent behavior, where relevant.
- Tests that pin implementation details (private calls, exact internals) instead of behavior; list them, do not rewrite them.
- A scenario another test (including an integration test) already covers: say so rather than duplicate it.

## Rating gaps (1-10)
- 9-10: data loss, security, system failure.
- 7-8: important logic that would cause user-facing errors.
- 5-6: edge cases that confuse or cause minor issues.
- 3-4: completeness only.
- 1-2: optional.
Only 7 and above must be fixed by adding a test. Lower ones are listed, not added. For each gap say which concrete regression the test would catch.

## Test level
- Unit by default.
- Integration or end-to-end only where a criterion crosses a boundary: a process, the file system, the network or a UI.
- Playwright only if the project is a web project that already has it. Never add a test dependency, framework or tool; that is a new issue.
- Follow the project's own test runner, file layout and naming (CLAUDE.md first).

## Writing a test
- One behavior per test, named for the behavior, in the project's existing style.
- Run it. A new test that passes proves the code already does it. A new test that fails because the code is wrong stays out of the commit: record it verbatim in test.md and return `fail`.
- Prove the test can fail: for each added test, state in one phrase what code change would turn it red.
