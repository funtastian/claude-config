# Implement #56
## Summary
The SM skill's "Unattended runs" section now requires every role dispatch to use `run_in_background: false`, so each pass is one continuous turn that ends at the Stop hook. A structure test asserts it.
## Behaviors
- Unattended section states the foreground rule -> `SM unattended runs dispatch every role in the foreground` in roles/structure.test.js (red -> green)
## Verification
node --test roles/ hooks/ -> 317 tests, 316 pass, 0 fail, 1 skipped
Live 2-item headless loop on roles-po-smoke: DEFERRED, the SM runs it after merge and checks the iteration count in the loop state file.
## Deviations
none (plugin version not bumped, per ANSWERS)
## Out of scope
- none
