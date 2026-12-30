# Test #124
STATUS: pass
LIVE: n/a no verification skill
## Trace
| Criterion | Test (file:name) | Coverage | Action |
|---|---|---|---|
| AC1 global rules below 7250 bytes | plan's check `wc -c`: 6846 | covered | none |
| AC2 SM skill below 14776 bytes | plan's check `wc -c`: 11924 | covered | none |
| AC3 unattended reads the reference first, every pass | roles/structure.test.js:SM skill alone says when a run is unattended and to read the reference first (#124) | covered | none |
| AC4 triggers and the quoted rule stay in the skill file | same test | covered | none |
| AC5 release and retrospective: condition stays, reference read before acting | roles/structure.test.js:SM skill keeps the release condition ...; SM skill keeps the retrospective conditions ... (#124) | covered | none |
| AC6 every base rule still stated, same strength | plan's check: rule-by-rule comparison of base and new text (this round): none missing, weaker or stricter | covered | none |
| AC7 merges with #123 without conflict | plan's check `git merge-tree --write-tree HEAD origin/main` (#123 = ebdaac8): exit 0 | covered | none |
| AC8 suite passes, no assertion dropped or loosened | `node --test`; diff of roles/structure.test.js (only the file read changed; one negative assertion now checks both files) | covered | none |
| AC9 PR description has the sizes | none: the PR is not open yet. The first 3 lines of implement.md `## Summary` hold both before/after pairs and the three reference sizes, equal to `wc -c` | n/a | check on the PR |
| AC10 implementation record lists moved, removed and deleted text | plan's check: list compared with the diff against BASE; no deletion missing, line numbers match | covered | none |

AC1, AC2, AC6, AC7 and AC10 are one-off checks as the plan's table defines them. No permanent byte-ceiling test was added: it would fail on the next legitimate new rule.
## Gaps
- [5] Text in ref/unattended.md is only partly pinned (24 h run-file expiry, one item per pass and `--unattended`, delete before summary, max-iterations) → a later edit dropping one would pass the suite (listed)
- [3] ref/retro.md content is not asserted → dropping "update the default branch first" would pass (listed)
- [3] The `STATUS: gate-failed` rule in ref/release.md is not asserted → dropping it would pass (listed)
## Added tests
- none: no missing criterion and no gap rated 7 or higher
## Failing tests (not committed)
- none
## Checks
- `node --test` (checks.js) on the branch → 2125 passed, 0 failed
- `node --test` on the tree merged with origin/main (395e790, throwaway copy in scratchpad) → 2131 passed, 0 failed
- `git merge-tree --write-tree HEAD origin/main` → exit 0
- `wc -c`: global/CLAUDE.md 6846, SKILL.md 11924, ref/unattended.md 2249, ref/release.md 778, ref/retro.md 107
- lint: the project has none
## Out of scope
- No verification skill in the project; `/roles:create-verification-skill` would add one.
- roles/.claude-plugin/plugin.json: this branch changes `roles/` without a version bump (0.6.1 here, 0.7.0 on main). README.md:20 says installed plugins are a cached copy per version, and earlier changes to `roles/` (#121, #122, #123) bumped it. Without a bump after the merge, installed copies would likely keep the old, longer SM skill. No criterion covers it.
