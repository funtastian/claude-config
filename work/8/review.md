# Review #8 (round 2)
VERDICT: changes-requested
## Checks
- `node --test roles/` (node v26.14.0) → 70 pass, 0 fail (incl. 3 new scan tests and the extended SM structure test)
- `node --test hooks/` → 14 tests, 13 pass, 0 fail, 1 skipped (hooks not touched)
- `node roles/po/scripts/scan.js .` on this worktree → exit 1 in 27.7 s; only `password assignment` hits in prose (`work/8/plan.md`, `work/8/review.md`) and the old `scan.test.js@2583fd0:21` blob in history. No token-shaped literal anywhere. The repo has 299 blobs reachable from all refs.
- Probe: `findSecrets` on runtime-built lines → now matches `OPENAI_API_KEY=sk-svcacct-…`, `DB_PASSWORD=…`, `db_password: …`, `client_secret = "…"`, `"password": "…"`, `export API_KEY=…`; stays silent for `password = process.env.PW`, `secret: ${{ secrets.X }}`, `passwordField: string`, kebab strings like `risk-assessment-framework-long`.
- Probe: scratch repo with 1500 committed one-line files (no findings) → `scan.js .` exit 0 after **2 min 5 s** (`time`), i.e. about 85 ms per blob, one `git cat-file blob` process each.
- Round-1 history probe (key committed, then `git rm`'d) is now a unit test: "scanDir finds a secret and a 51 MB file committed once and removed later" → passes, reports `old.txt@<sha>` and `big.bin@<sha>`.
- No lint or build in this project.

## Spec
- Issue: PO role, slicing and triage adapted to gh, ready checklist before `ready` → met (unchanged since round 1)
- Issue: bootstrap a private repo, secret and >50 MB scan first, stop and ask on findings → met in behavior: scan now covers every blob reachable from any ref (scan.js:59-86, agent.md:36) and the realistic secret shapes (scan.js:18,20; scan.test.js:131-137); private check failure now blocks (agent.md:37). See Finding 1 for run time.
- Issue: BACKLOG.md items become issues, then BACKLOG.md deleted → met
- Issue: `omitClaudeMd: true` → met
- AC1 plugin + structure test → met
- AC2 51 MB file + ghp_ token, exit 1; clean silent; gitignored not scanned → met (plus history cases)
- AC3 backlog.js → met
- AC4 agent modes, checklist, bootstrap order, return block → met
- AC5 SM step 0 bootstrap; epics to slice, bugs to triage → met: step 1 routes `epic`-labelled numbers to slice before the lane pick (SKILL.md:52), step 1a files the parent with `epic` first, then slices (SKILL.md:48); structure.test.js:202-205 asserts both.
- AC6 live bootstrap and slice → n/a here (SM's check after merge)
- Round-1 findings 1-3 → fixed as described above. No scope creep found.

## Findings
- [Important] roles/po/scripts/scan.js:78 `scanHistory` spawns one `git cat-file blob <sha>` process per blob. Measured on this machine: 1500 blobs → 125 s, this repo's 299 blobs → 28 s. The PO runs the scan through Bash with the default 120 s timeout (agent.md:36 sets none), so bootstrap of any local repo with roughly 1400+ historical blobs (a few hundred commits) times out before the scan finishes and cannot proceed; on Windows process spawn is the cost, so this scales linearly with history. → Read all blob contents through one process: spawn `git cat-file --batch` once, write the wanted shas (those with size <= MAX_TEXT from the existing `--batch-check` pass) to stdin, and parse the `<sha> blob <size>\n<content>\n` records from stdout (or `execFileSync` with `input` and a large `maxBuffer`, chunked if needed). Keep the existing tests; optionally add one with a few hundred blobs and a time bound. (confidence 80)

## Minor
- roles/po/scripts/scan.js:99 A secret or big file in a tracked file is reported twice: once as `<path>:<line>` from the tree and once as `<path>@<sha>:<line> (in git history)` from the HEAD blob (see this repo's own scan output). Skipping history blobs whose sha equals the current index blob for that path, or deduping by path+line, would halve the noise the user has to read.
- roles/po/agent.md:36 "a re-run after the user fixed or ignored the files" does not fit history findings: ignoring or deleting the file does not remove it from history. One clause telling the SM that `@<sha>` findings need a history rewrite (or a fresh repo without that history) would save a confused round trip.
- roles/po/scripts/scan.js Text files between 5 and 50 MB (tree and history) are still neither flagged nor content-scanned; the implementer noted it as a deliberate limit. A one-line "text over 5 MB not scanned" notice would make the gap visible.

## Out of scope
- none
