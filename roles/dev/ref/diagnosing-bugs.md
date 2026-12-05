<!-- Adapted from mattpocock/skills (engineering/diagnosing-bugs), MIT, (c) 2026 Matt Pocock. See roles/THIRD_PARTY.md. -->
# Diagnosing a bug

Redact every secret in anything you write down (`<REDACTED>`); build loops against environment variables.

## 1. Build a feedback loop (this is most of the work)
Get one command that goes red on **this** bug. In rough order of preference:
1. a failing test at the seam that reaches the bug,
2. a curl or HTTP script against a running dev server,
3. a CLI call with a fixture input, diffed against a known-good output,
4. a headless browser script (Playwright) asserting on DOM, console or network,
5. a replayed captured request or log,
6. a throwaway harness calling the code path with mocked dependencies,
7. a property or fuzz loop for "sometimes wrong",
8. `git bisect run` when it broke between two known states.

Done when the command is **red-capable** (asserts the user's exact symptom), **deterministic**, **fast** (seconds) and runs unattended. You have run it at least once and seen red. If you cannot build one, return `STATUS: blocked`: list what you tried and what you need (environment access, a log, a captured artifact). No loop, no hypotheses.

Flaky bug: raise the reproduction rate (loop the trigger, add stress, pin time and seeds) until it is debuggable.

## 2. Reproduce and minimise
Confirm it is the user's failure, not a nearby one. Then cut inputs, config and steps one at a time until every remaining element is needed to stay red.

## 3. Hypothesise
Write 3–5 ranked, falsifiable hypotheses before testing any: "If X is the cause, changing Y makes it disappear." Put the list in implement.md under Summary; don't wait for anyone.

## 4. Instrument
One variable at a time, each probe tied to a hypothesis. Debugger first, targeted logs second, never log-everything. Tag every debug line with one prefix (e.g. `[DEBUG-a4f2]`). Performance bugs: measure a baseline first, then bisect.

## 5. Fix with a regression test
If a seam exists where the test exercises the real bug pattern: turn the minimised repro into a failing test there, watch it fail, fix, watch it pass, re-run the original loop. If no such seam exists, say so under Out of scope; that is a design finding.

## 6. Clean up before returning
- The original loop no longer reproduces.
- The regression test passes, or its missing seam is documented.
- `grep` the debug prefix: nothing left. Throwaway harnesses deleted.
- The confirmed hypothesis is named in the commit message.
