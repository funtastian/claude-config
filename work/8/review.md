# Review #8 (round 4)
VERDICT: approve
## Checks
- `node --test roles/` (node v26.14.0) → 73 pass, 0 fail
- `node --test hooks/` → 14 tests, 13 pass, 0 fail, 1 skipped (hooks not touched)
- `node --test` (repo root) → 87 tests, 86 pass, 0 fail, 1 skipped
- Regression test really fails without the fix: `git show 0520c0d:roles/po/scripts/scan.js` copied to the scratchpad next to the current scan.test.js → 11 pass, **1 fail**: "scanDir reports the committed blob when the tracked file is edited or deleted unstaged". With the fix: passes.
- Batch test ("finds a secret in the last of several history blobs") mutation probe, scratch copies only: `pos += w.size` (drop the +1) → fails; `pos = out.indexOf(10, pos)` (drop the +1) → fails. `pos += w.size + 2` and `w.size - 1` → still pass, but both are harmless (the `indexOf(10)` header search resyncs; dropping the trailing LF loses no text). The test pins the offsets that matter.
- CLI probes on scratch repos (commit `a.txt` with an AWS key, then change the working tree), `node scan.js .`:
  - edit unstaged (` M`) → `a.txt@9d52f96:1 … (in git history)`, exit 1 (round 3 Critical fixed)
  - delete unstaged (` D`) → history finding, exit 1
  - staged clean (`M `) → history finding, exit 1
  - staged clean + working copy with the key again (`MM`) → tree and history finding, exit 1
  - `git rm --cached` → tree and history finding, exit 1
  - unstaged rename → `c.txt:1` and history finding, exit 1
  - same blob at two paths, one edited unstaged → `a2.txt:1` (the blob's content is still read through the clean path), exit 1
  - `git update-index --assume-unchanged a.txt` + edit → **exit 0** (see Minor 1)
  - `git update-index --skip-worktree a.txt` + delete, and a sparse checkout → **exit 0** (see Minor 1)
- No lint or build in this project. Worktree left clean (`git status --short` empty before writing this file).

## Spec
- Issue: PO role, slicing and triage adapted to gh, ready checklist before `ready` → met (unchanged)
- Issue: bootstrap a private repo, "secret and >50 MB scan first; stop and ask if anything is found" → met. The round 3 hole (unstaged edit or delete hides the committed blob) is closed (scan.js:73-78, test scan.test.js "edited or deleted unstaged"). Remaining gap only with index flags that tell git to ignore the working tree (Minor 1).
- Issue: BACKLOG.md items become issues, then BACKLOG.md deleted → met
- Issue: `omitClaudeMd: true` → met
- AC1 plugin + structure test → met
- AC2 51 MB file + ghp_ token, exit 1; clean silent; gitignored not scanned → met (tests pass)
- AC3 backlog.js → met
- AC4 agent modes, checklist, bootstrap order, return block → met
- AC5 SM step 0 bootstrap; epics to slice, bugs to triage → met
- AC6 live bootstrap and slice → n/a here (SM's check after merge)
- Round 3 Critical → fixed, regression test fails before and passes after
- Round 3 Minor (multi-blob batch test) → fixed (see mutation probe)
- No unrequested behavior added in ef1daf3 (scan.js +4/-2, one test each for the two round 3 items).

## Findings
- none

## Minor
- roles/po/scripts/scan.js:74-78 Tree and history together still miss a HEAD blob when its index entry has the assume-unchanged or skip-worktree bit (also every path outside a sparse checkout): `ls-files -m -d` does not report those paths, so the blob counts as "current" while the tree scan reads other content or nothing. Verified: committed key + `--assume-unchanged` + edit → exit 0; `--skip-worktree` + delete → exit 0. Round 2 (no dedupe) caught both. Rare for a local-only bootstrap target, so it does not block. One-line fix: read `git ls-files -s -v -z` and add to `current` only entries tagged `H` (lowercase = assume-unchanged, `S` = skip-worktree); add a test with `git update-index --assume-unchanged`.

## Out of scope
- none
