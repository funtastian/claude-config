# Test #70
STATUS: pass
## Trace
| Criterion | Test (file:name) | Coverage | Action |
|---|---|---|---|
| AC1 500 KB Remove-Item allow <2s | hooks/guard.test.js: scanTimed 'Remove-Item repeated, harmless target (AC1)' | covered | none |
| AC2 per-rule 500 KB allow/deny (rm, Remove-Item, cmd rd, PS rd) | guard.test.js: scanTimed '... (AC2)' x8 | covered | none |
| AC3 Bash separators allow | guard.test.js: table allow 'rm -rf build 2>/dev/null; ls ~' etc. | covered | none |
| AC4 PS separators allow | guard.test.js: table allow Remove-Item ...; / && / \| | covered | none |
| AC5 fail closed on split deletes/quotes | guard.test.js: table deny (rm; rm, "a;b", Remove-Item; Remove-Item) | covered | none |
| AC6 `*>` allowed | guard.test.js: table allow `*>$null`, `*>>`, `*>&1` | covered | none |
| AC7 real `*` denied | guard.test.js: table deny `* *>$null`, `*`, bash `rm -rf x *>/dev/null` | covered | none |
| AC8 PS rd/rmdir alias deny, pwsh -c | guard.test.js: table deny rd/rmdir/-r -fo/~, pwsh -c | covered | none |
| AC9 rd/rmdir harmless allow | guard.test.js: table allow `rd -Recurse -Force .\build`, `rmdir .\build` | covered | none |
| AC10 existing suite passes | whole guard.test.js | covered | none |
## Gaps
- [2] AC1 and first AC2 Remove-Item row are duplicate tests → none (listed)
## Added tests
- none
## Failing tests (not committed)
- none
## Checks
- node hooks/*.test.js (4 files) → pass 420+7+4+9, fail 0
## Out of scope
- none
