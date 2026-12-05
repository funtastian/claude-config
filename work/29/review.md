# Review #29
VERDICT: approve
## Checks
- cd roles/sm/skills/sm/scripts && node --test → 21 tests, 21 pass, 0 fail (no lint or build in this repo; these are the only *.test.js files)
## Spec
- epics are never picked → met (next.js:6 adds `epic` to SKIP, applied at next.js:28; next.test.js:46 adds an `epic` case where the epic is a sev:1 bug that would win without the skip, so the test fails without the fix)
- `labels.js` creates an `epic` label → met (labels.js:20 `epic`, ededed, "Tracker, not a work item"; labels.test.js:8 asserts it is in the standard set)
- #1 carries `epic` → deferred to the SM after merge, as agreed; not counted
- No unrequested behavior: the SKILL.md step 0 wording only documents the new skip
## Findings
- none
## Minor
- roles/sm/skills/sm/SKILL.md:27 still describes labels.js as creating "type, sev, prio, status" labels; `epic` is none of these. Could say "(type, sev, prio, status, epic)".
- roles/sm/skills/sm/scripts/labels.test.js:7 test name "covers type, sev, prio and status labels" no longer matches its list, which now includes `epic`.
## Out of scope
- none
