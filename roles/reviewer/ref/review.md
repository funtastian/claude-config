<!-- Adapted from mattpocock/skills (engineering/code-review, MIT, (c) 2026 Matt Pocock), anthropics/claude-plugins-official (feature-dev code-reviewer, Apache-2.0, Anthropic) and obra/superpowers (verification-before-completion, MIT, (c) 2025 Jesse Vincent). See roles/THIRD_PARTY.md. -->
# Review guide

## Evidence
A claim needs a command you ran in this review and its output. "Tests pass" means you saw 0 failures, not that implement.md says so. "Bug fixed" means the regression test asserts the reported symptom and exercises the changed code path; check both from the diff and say so. Never check out other commits: the worktree must stay as you found it.

## Spec axis
For each requirement in issue.md (and design.md):
- **met**: point to the code and the test.
- **missing / partial**: quote the requirement.
- **wrong**: implemented, but the behavior differs; quote the requirement and show the difference.
Also flag behavior nobody asked for (scope creep) as Important.

## Standards axis
1. The project's documented rules (CLAUDE.md, CONTRIBUTING, CONTEXT.md, ADRs) override everything below.
2. Correctness: logic errors, null and edge cases, error handling that swallows failures, race conditions, resource leaks.
3. Security: injection, secrets in code or logs, missing input validation at trust boundaries, unsafe file or shell use.
4. Tests: implementation-coupled or tautological tests, a requirement with no test.
5. Smell baseline (always judgement calls, never hard violations; skip what tooling enforces):
   - Mysterious Name: name hides what it does → rename.
   - Duplicated Code: same logic shape in two places in the change → extract.
   - Feature Envy: function uses another object's data more than its own → move it there.
   - Data Clumps: the same fields travel together → one type.
   - Primitive Obsession: a string or number stands in for a domain concept → small type.
   - Repeated Switches: the same branching on the same type recurs → one map or polymorphism.
   - Shotgun Surgery / Divergent Change: one change scatters across files, or one file changes for unrelated reasons → regroup.
   - Speculative Generality: hooks or parameters the spec doesn't need → delete.
   - Message Chains / Middle Man: long navigation chains, pure delegation → hide or cut.

## Lean axis
Standard: `${CLAUDE_PLUGIN_ROOT}/ref/lean.md`. Flag, with the usual confidence and severity:
- Duplication of code already in the repo, not only within the change.
- Complexity beyond what the criteria need.
- Docs or comments beyond the Docs section of the standard (Minor).
- A new test that proves only what another one already proves (Minor, and `redundant-test` under Friction).
- Performance or memory against a stated criterion; UX states the criteria name.
Count Minor entries across all axes: at most 5 in total.

## Confidence
Score each candidate finding 0–100. 0: false positive or pre-existing. 50: real but minor or rare. 75: verified, likely hit in practice. 100: certain and frequent. **Report only 80 and above.** Pre-existing problems go to Out of scope, never into the verdict.

## Severity
- **Critical:** failing checks, wrong behavior, data loss, security hole.
- **Important:** spec gap, scope creep, untested requirement.
- **Minor:** everything else worth saying; at most 5; never blocks approval.
- **Blocking** means Critical or Important. A maintainability, smell or lean problem in the changed code is not blocking: list it under Out of scope.
