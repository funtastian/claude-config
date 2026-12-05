# Review #8 (round 3)
VERDICT: changes-requested
## Checks
- `node --test roles/` (node v26.14.0) → 71 pass, 0 fail (includes the new test "reports a tracked secret once")
- `node --test hooks/` → 14 tests, 13 pass, 0 fail, 1 skipped (hooks not touched)
- Timing probe (re-run): scratch repo with 1500 files committed twice (3004 objects; the 1500 old blobs are read through the new batch reader) → `scan.js .` exit 0 in **3.4 s** (`time`). Round 2: 1500 blobs took 125 s. The round-2 Important finding is fixed.
- Batch parser probe: 7 blobs of different sizes committed then `git rm`'d, a secret on line 4 of `p6 with space.txt` and on line 2 of a CRLF file `p7.txt` → both reported with the right path, line and short sha; exit 1. Header/content offsets are parsed correctly.
- Dedupe hole probe: commit `a.txt` with an AWS key → scan reports `a.txt:1`, exit 1. Then overwrite `a.txt` with `clean` and do not stage it (`git status`: ` M a.txt`; `git show HEAD:a.txt` still has the key) → scan prints nothing, **exit 0**. See Finding 1.
- No lint or build in this project. Worktree left clean (`git status --short` empty).

## Spec
- Issue: PO role, slicing and triage adapted to gh, ready checklist before `ready` → met (unchanged)
- Issue: bootstrap a private repo, "secret and >50 MB scan first; stop and ask if anything is found" → **wrong** since 0520c0d: a secret or big file in HEAD is missed when the working copy of that path differs from the index (Finding 1). Round 2 caught this case.
- Issue: BACKLOG.md items become issues, then BACKLOG.md deleted → met
- Issue: `omitClaudeMd: true` → met
- AC1 plugin + structure test → met
- AC2 51 MB file + ghp_ token, exit 1; clean silent; gitignored not scanned → met (tests pass)
- AC3 backlog.js → met
- AC4 agent modes, checklist, bootstrap order, return block → met
- AC5 SM step 0 bootstrap; epics to slice, bugs to triage → met (unchanged)
- AC6 live bootstrap and slice → n/a here (SM's check after merge)
- Round 2 Important (one process per blob) → fixed (scan.js:88-103; 3.4 s for 1500 blobs)
- Round 2 Minor 1 (duplicate tree and history finding) → fixed, but the fix opens Finding 1
- Round 2 Minor 2 (history findings need a rewrite) → fixed (agent.md:36)
- Round 2 Minor 3 (text 5-50 MB not scanned) → not changed; it was Minor and the limit is documented in implement.md

## Findings
- [Critical] roles/po/scripts/scan.js:70-82 The dedupe skips every history blob whose sha is in the **index** (`git ls-files -s`), but the tree scan reads the **working tree**. When a tracked file is changed or deleted on disk without staging, its index blob (= HEAD blob, which the push sends) is scanned by neither pass. Verified above: committed key, unstaged edit → exit 0. This is exactly the path the agent describes: the scan reports `a.txt:1`, the user "fixed" the file, the re-run starts at step 2 (agent.md:36) and finds nothing, and step 4 pushes HEAD with the key. The same goes for a >50 MB tracked file deleted from disk without `git rm`. → Only skip a blob when the working copy of that path matches the index: build `current` from `git ls-files -s -z` minus the paths in `git ls-files -m -d -z` (modified or deleted in the working tree). Add a regression test next to "reports a tracked secret once": commit a secret, overwrite the file without staging, expect a finding (`a.txt@<sha>` in history). (confidence 95)

## Minor
- roles/po/scripts/scan.test.js The batch reader has no test with several blobs in one chunk where the finding is not in the first blob; the existing history test would not catch an off-by-one in the offset parsing. My probe above shows it is correct today; a 3-4 blob case would keep it that way.

## Out of scope
- none
