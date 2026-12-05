# #50 PO scan misses committed secrets in assume-unchanged / skip-worktree files

`roles/po/scripts/scan.js` dedupes history blobs against the index. It misses a committed secret when the file has the assume-unchanged or skip-worktree flag. That includes every file outside a sparse checkout. Repro: commit a key, run `git update-index --assume-unchanged a.txt`, edit the file; the scan exits 0. With `--skip-worktree` plus a delete, the result is the same.

**Fix:** read `git ls-files -s -v -z` and skip a blob only when its entry is tagged `H`. Add a regression test for each flag.

**Done when:** both repros exit 1 with an `@<sha>` finding, and `node --test roles/` passes.

Found while working on #8 (review round 4).

