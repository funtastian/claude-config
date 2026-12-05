<!-- Adapted from mattpocock/skills (engineering/tdd, tests.md, mocking.md), MIT, (c) 2026 Matt Pocock. See roles/THIRD_PARTY.md. -->
# Test-first, one slice at a time

## The loop
- **Red before green.** Write one failing test, run it, see it fail for the right reason. Then write only enough code to pass it. No speculative features.
- **One slice per cycle.** One behavior, one test, one minimal implementation, then commit. Each test is a tracer bullet that responds to what the last cycle taught you.
- **Never horizontal.** Writing all tests first and then all code tests imagined behavior and locks in structure too early.
- Refactoring is not part of the loop; the Reviewer flags it.

## Seams
A seam is the public boundary where you observe behavior without reaching inside. Test only there.
- Take the seams from design.md if it exists; otherwise pick the narrowest public interface the issue's behavior shows through, and name it in implement.md.
- If choosing the seam would change what the user gets (e.g. testing via the API vs. the UI), return `STATUS: blocked` with the choice as a question.

## Good tests
- Verify behavior through the public interface; they survive refactors and read like a spec ("user can checkout with a valid cart").
- One logical assertion per test; the name says WHAT, not HOW.
- Expected values come from an independent source: a known literal, a worked example, the spec.

## Anti-patterns
- **Implementation-coupled:** mocks internal collaborators, tests private methods, asserts call counts or order, or verifies through a side channel (querying the database instead of reading back through the interface). Tell: it breaks on a refactor that keeps behavior.
- **Tautological:** the assertion recomputes the expected value the way the code does (`expect(add(a, b)).toBe(a + b)`), so it can never disagree with the code.

## Mocking
Mock only at system boundaries: external APIs, time and randomness, sometimes the database or file system. Never mock your own modules. If a boundary is hard to mock, pass the dependency in (dependency injection) and prefer one function per external operation over a generic fetcher.
