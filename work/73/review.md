# Review #73 (round 3)
VERDICT: approve

## Checks
- `node --test hooks/` (all hook tests) → 728 tests, 727 pass, 0 fail, 1 skipped (the existing statusline skip)
- `node --check hooks/guard.js` → ok. The repo has no lint or build config.
- BASE guard.test.js run against the HEAD guard → 601 tests, 600 pass, 1 fail. The one failure is `find . -name '*.tmp' -delete`, the planned AC3 move. AC10 holds.
- HEAD guard.test.js run against the BASE guard → 707 tests, 33 fail. All 33 are #73 allow rows, including the 8 new 500 KB timed rows, which assert allow. Every deny row passes at BASE, so the regression rows really depend on the fix.
- Timing (in-process, 30 inputs of 500 KB): the round-2 set plus inputs aimed at the round-3 code: `[` in find `-name`/`-regex`, grep pattern, grep `-e`, gci `-Include`/`-Include:`/`-Filter`, `]]]...[`, `[x]` repeated, `\a` and `a*` repeated, a quoted `|||`, `a|` in `-regex`, a `-lLlL` cluster, repeated `--inv`, repeated `-print`, PowerShell leading-`|` chains, blank lines, and filtered gci lines. Worst case is 370 ms (`find . -regex [[[...`). BASE takes up to 230 ms on the same inputs. The spawned hook takes 108-216 ms on 5 of them. Finding 1 is fixed.
- Hand cases: round 2's 102 cases plus 112 new round-3 cases (scratchpad r3/cases.js). Every round-2 finding row matches. All mismatches are listed under Minor, or my expectation was wrong: an unclosed `[` is a literal, so `-name '*['` is a filter; `rm -rf 'a|b'` is a literal target.
- Differential fuzz, BASE vs round-2 HEAD (ed5aefc) vs HEAD: 2 × 150k generated commands. The generators cover output actions in every position, regex patterns, grep `-l`/`-L`/`--inv`/`--files-without` clusters, quoted `|`, PowerShell leading `|` with 0-4 transform stages, CRLF and blank lines. Results: 0 allow→deny, and **0 commands that round 2 denied and HEAD allows**. Compared with BASE there are 232 and 247 distinct deny→allow shapes. The ones that stay inside one pipeline (14 and 11) all end in a filtered `.`, or are PowerShell parse errors (`-Include -Inc`, `-Exclude |`, a trailing `,`). Every other shape has the delete in a separate statement, which the plan's Assumptions allow.

## Spec
- Round-2 Critical (quadratic `isFilterPattern`) → fixed. guard.js:327-347 is one pass and searches for `]` only past the last close, so the cost is linear (timings above). 8 timed rows were added in guard.test.js:676-683, and they pass.
- Round-2 Important (PowerShell leading `|` loses a filtered dot) → fixed. guard.js:585-597 adds `heldDot` and makes `held` take a consumed `pendingDot`. All 3 review forms, plus CRLF, deny, and so do the variants I added: 2-3 transform stages over leading pipes, blank lines, indented `|`, mixed `|`+NL and NL+`|`, `Split-Path`, `Sort-Object`. The direct `...-Include *.tmp` + NL + `| Remove-Item` stays allowed, with and without a blank line.
- Round-2 Important (find output action before the filter) → fixed. guard.js:348, 357, 363, 384 and 485 add a sticky `out` mark, used by the stage, the run and the `-delete` wipe check. `-print`, `-print0`, `-ls`, `-printf`, `-fprint`, `-exec`/`-execdir`/`-ok` before the filter all deny, as does `-o -print` and `-prune -o -print`. `-name x -print`/`-print0 | xargs rm`, `-name x -exec rm`, `-print -delete` after the filter, and `-prune -exec rm` all stay allowed.
- Round-2 Minors (match-everything patterns, `--inv`, a later `-L`) → mostly fixed (`x*`, `foo|`, `|foo`, `\|`, `.*x*`, `x|`, `--inv`, `--invert-m`, `-L`, `-rlL`, `--files-without[-match]` all deny). Gaps remain (Minor 1).
- AC1-AC3, AC7 and AC9 everyday forms → still allowed (plan rows plus round-2 extras).
- AC4, AC5, AC6 and AC8 → met.
- AC10 → met for the suite. "Commands whose delete reaches ... the whole current folder are still denied" → met, apart from the heuristic and contrived forms under Minor.
- Design constraint (linear scan, 500 KB < 2 s) → met.

## Findings
- none

## Minor
- guard.js:327-347 (regex heuristic). These match-everything regex patterns still count as filters. Each denies at BASE and is allowed at HEAD (and was allowed in round 2): `grep -rlE '(foo)?' .`, `grep -rlE 'x{0,}' .`, `grep -rl '[a]*x*' .`, `grep -rl 'x*[ab]*' .`, each piped to `| xargs rm -rf`. Possible fix: in regex mode, count a pattern that contains `(` or `{` as no filter, and do not count a bracket class followed by `*` or `?` as an atom.
- guard.js:458-470 (pattern slot). A pattern attached to its option is not read as the pattern, so the next operand is taken for it. Each of these denies at BASE and is allowed at HEAD: `grep -rl --regexp='' foo . | xargs rm -rf`, `grep -rl --regexp= foo .`, `grep -rl -e'' foo .`, `grep -rl -f pats .`, and the unfixed `grep -rl -e '' src .`. The `-e ''` case can be closed: in the quote branch (guard.js:565), a quote that closes right after it opened while `stage.takesPat` is set should set `stage.all`. Treat `--regexp=`/`-e<attached>` values with isFilterPattern, and `-f`/`--file` as no filter.
- implement.md:35-36 (three Minors marked not fixed). Each is a deny→allow change against BASE. I checked all three: deny at BASE, allow at round 2 and at HEAD. That contradicts the line "neither is a deny->allow regression". None of them is blocking. The `-e ''` case is covered in the item above. The stage.del case (`xargs dirname rm`, `-OutVariable del`) needs a contrived extra word. The `sh -c '... $(realpath $(dirname {}))'` case is a computed path, which design Out of scope covers; the plain `$(dirname {})` form becomes `rm -rf .`, and GNU rm refuses that.

## Knowledge candidates
- find output before the filter: find evaluates left to right, so `-print`/`-ls`/`-exec` read before the name filter acts on every entry; the guard marks the find run or stage `out` and it reaches the folder (seen: hooks/guard.js markFindWord, `FIND_OUTPUT_OPTS`)
- held filtered dot: PowerShell keeps a statement's own filtered `.` across a newline (`heldDot`) and hands it to a leading `|`, while a dot already consumed by a transform stage becomes a `held` target (seen: hooks/guard.js deleteDeny, round-3 fix)
- regex no-filter rule: a grep or find `-regex` pattern with `|` (also quoted or `\|`), or with every atom starred or optional, matches the empty string and is no filter (seen: hooks/guard.js isFilterPattern(w, true))

## Out of scope
- `$env:HOME` is not a TARGET. `Remove-Item -Recurse -Force $env:HOME` and `${env:HOME}` are allowed at BASE and at HEAD; only `$env:USERPROFILE` and `$HOME` deny (guard.js:279). PowerShell 7 on Linux or macOS sets HOME. This predates the change; candidate for a new issue.
- Round 1's notes still stand: `rm -rf ${HOME:-/}` and `rm -rf ${PWD:0:1}` on their own are allowed at BASE and at HEAD.
