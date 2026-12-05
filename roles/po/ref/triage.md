<!-- Adapted from mattpocock/skills (triage, AGENT-BRIEF, OUT-OF-SCOPE, MIT, Matt Pocock). Modified: condensed to bug intake, adapted to gh REST and this harness's labels. See roles/THIRD_PARTY.md. -->
# Bug intake guide

Turn a bug report in words into one bug issue an agent can pick up without asking anything.

## Steps
1. **Search first.** Look through open issues for 3 to 5 key words. If one clearly matches, add the new facts as a comment there and create nothing.
2. **Check redundancy.** Search the code by domain concept, not only the reporter's wording. If the behavior already works, say where and create nothing.
3. **Verify the claim.** Try the reporter's steps when you can (read the code path, run the command). Record the result: confirmed (with the code path), failed, or too thin. A confirmed repro makes a much stronger issue.
4. **Too thin?** If steps or expected behavior are missing and cannot be found out from the code, create the issue without `ready` and list the specific questions in a comment ("what we know", "what we still need"). Questions must be concrete, never "please add more info".
5. **Write the issue** with the template below, labels `bug`, `sev:<1-3>`, `prio:2`, and `ready` only if it passes `ready.md`.

## Severity
- `sev:1`: data loss, security problem, or work is blocked with no way around.
- `sev:2`: a feature is broken but there is a workaround.
- `sev:3`: cosmetic or minor annoyance.

## Issue template
```
## Summary
<one line: what is broken>

## Steps to reproduce
1. <step>

## Expected
<what should happen>

## Actual
<what happens instead, with the exact error text>

Done when: <one testable sentence, usually "the steps above give the expected result and a regression test covers it">

## Out of scope
- <adjacent thing that must not be changed here>
```

## Writing durable briefs
The issue may wait for weeks while the code changes. Describe behavior and contracts (names of types, commands, outputs), not file paths or line numbers. Say what, not how. Every criterion must be independently testable. State what is out of scope so the implementer does not gold-plate.

## Rejected requests
A request that is already built is closed with a pointer to where it lives. A request that is rejected gets a short polite reason in a comment, then is closed. The PO does not close issues without the SM or user asking: it reports the recommendation instead.
