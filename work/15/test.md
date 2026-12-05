# Test #15
STATUS: pass
## Trace
| Criterion | Test (file:name) | Coverage | Action |
|---|---|---|---|
| AC1 settings has command statusLine, script installed | hooks/statusline.test.js: "cloud settings wire a command status line..." + "setup installs the status line script when downloads succeed" | covered | added test |
| AC2 dirty repo exact output | "dirty repo prints model, ctx, folder and branch with star" | covered | none |
| AC3 clean repo exact output | "clean repo prints branch without star" | covered | none |
| AC4 no model/ctx, non-git | "no model, no context, non-git folder prints only the folder" | covered | none |
| AC5 empty/invalid input exit 0, no stderr | "empty input ..." and "invalid JSON ..." | covered | none |
| AC6 PC and cloud outputs identical | "output matches the PC status line script on the same inputs" | covered (skips if ~/.claude/statusline.js absent; ran, not skipped) | none |
| AC7 failed download: exit 0, message, rest installed | "setup survives a failed download and still installs the rest" | covered (network-error style failure; missing-file uses the same fetch path) | none |
| AC8 phone shows status line | none | n/a: manual (user) | listed |
| AC9 not-possible comment and close if AC8 fails | none | n/a: manual (user) | listed |
## Gaps
- [7] AC1 only checked the setup.sh text, not that a successful setup installs statusline.js → fetch line removed or path changed would go unnoticed (added)
- [3] Rounding of 42.4 and 42.5 only in one direction each; fine.
## Added tests
- hooks/statusline.test.js: "setup installs the status line script when downloads succeed" → runs setup.sh with a fake curl; red if setup stops fetching or installing ~/.claude/statusline.js.
## Failing tests (not committed)
- none
## Checks
- node --test hooks/ → 14 pass, 0 fail, 0 skipped
- bash -n cloud/setup.sh → ok
## Out of scope
- AC6 depends on the PC copy at ~/.claude/statusline.js, which can drift from hooks/statusline.js (already noted in implement.md).
