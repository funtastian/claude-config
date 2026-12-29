# Lean standard

Lean: the smallest change that meets the acceptance criteria. Build nothing beyond the acceptance criteria. UX, performance and memory criteria and checks apply only where the issue touches them.

## Simplicity
No dead code (unused functions, parameters, commented-out code). No hooks, options or abstractions the criteria do not ask for.

## Reuse
Search the repo for existing code before writing new code; reuse or extend it. Do not duplicate what the repo already has.

## Docs
Code explains itself through names, types and tests. Write a comment only for a reason the code cannot show, in one line. No docstrings that repeat the signature, no comments that retell the code, no new doc files unless a criterion asks for one. README: only what a user needs to install and run it; change the existing line instead of adding a paragraph. Delete docs the change makes wrong.

## Performance and memory
A criterion states a number: a time or memory limit at a stated input size. Its test asserts against that number with 2 to 4 times headroom, so it is not flaky.

## UX
Where a user sees the change, cover each state that applies: loading, empty and error.
