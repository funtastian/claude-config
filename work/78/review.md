# Review #78
VERDICT: approve

Round 2. This round checks the round-1 fixes (c1d6a4f) and the whole branch against BASE 6557b97.

## Checks
- `node --test hooks/guard.test.js` (worktree) → 946 tests, 946 pass, 0 fail (87.8 s). The repo has no lint or build.
- `git diff BASE...HEAD -- hooks/guard.test.js` → 0 removed lines, so no BASE row was edited.
- `GUARD_SCRIPT=<BASE guard.js> node --test --test-name-pattern=78 hooks/guard.test.js` → 81 tests: 52 fail on BASE, 29 pass. The 29 that pass are the 7 round-2 "Unicode space in an option value" rows (BASE already asked on these, and they now guard that ask), the timing rows, and the AC10 `restore \`+LF `a.js` row. All 5 U+0085 rows fail on BASE, so they really exercise the fix.
- BASE vs HEAD fuzz, in-process (scratchpad `r78b/fuzz3.js`, libs rebuilt from HEAD). Separators were ASCII space, tab, U+00A0, U+2003, U+3000, U+FEFF, U+0085, U+2028, U+1680, U+202F, U+200B and U+180E, placed in every position, including inside `-C`/`-c` values.
  - Unicode runs: seeds 1, 7 and 42 at 40000 cases each, then seeds 5, 77 and 1234 at 80000 each → **0 ask→allow**.
  - Round-1 script `fuzz2.js` seed 1 → 0. It gave 504 in round 1.
- ASCII fuzz (`ASCII=1`, separators include `\`+LF, `\`+CRLF, backtick+LF, `;` and `&&`), seeds 3, 9, 11 and 23 at 60000 cases each → 0, 217, 216 and 217 ask→allow. All are on Bash and all contain `\`+LF. `classify.js` joins `\`+LF the way Bash does and re-runs BASE on the joined text: BASE allows every one of them (0 still ask). So the only ask→allow cases are the AC10 false asks that the spec asks to remove, and the round-1 `\`+CRLF case is gone.
- Hostile ~500 KB timing on the spawned hook, both tools (`r78b/timing2.js`): the 18 round-1 inputs plus 13 new ones aimed at the PS space view. The new ones include repeated `git -C x`+NBSP, `git status`+NBSP, `git`+NBSP+`stash x`, `-C a`+NBSP+`b` followed by 500 KB of words, `git`+U+0085+`clean x`, `git clean`+NBSP+path with `-f` at the end, NBSP restore with `\`+LF, the quote idiom with NBSP, mixed U+3000 and ASCII, `-c k=v`+U+0085, checkout/switch with NBSP, and the changed ideographic row → max 454 ms (Bash, repeated `git switch`+NBSP+`-q`). BASE peaks at 301 ms on the same set. Everything is far under the 2 s limit.
- Stdin split check (`r78b/chunk.js`, the write is split inside a 2-byte or 3-byte character) → BASE allows every case and HEAD asks every time, on both tools, including the 100000-NBSP form.
- PowerShell tokenizer (`[PSParser]::Tokenize`, Windows PowerShell 5.1, `r78b/tok.ps1`) → splits at U+00A0, U+0085, U+1680, U+2000, U+2003, U+200A, U+2028, U+2029, U+202F, U+205F and U+3000. Does not split at U+FEFF, U+200B or U+180E. This matches `PS_BREAKS` (guard.js:266) exactly.

## Spec
- Round-1 Critical (a Unicode space inside an option value hides the subcommand) → fixed (guard.js:255-272). The ASCII-only split is back in gitWordEnd, walk and wordScan. The PS space view only runs when the original chain gave no reason, so its asks are added to the original ones and none are lost. The 7 round-1 repro commands now ask on both tools (spawned hook). Fuzz shows 0 ask→allow.
- Round-1 Important (U+0085) → fixed. U+0085 is in PS_BREAKS. `git -C x`/`reset`/`clean`/`stash`/`checkout` + U+0085 forms all ask on both tools (BASE allowed them), with 5 PowerShell rows.
- AC1 Unicode spaces → met for U+00A0, U+2003 and U+3000 (sameAsk loop on both tools). Plan AC1 also lists U+FEFF. The Dev dropped it (changed row 1, below), which is correct: plan AC1 was based on a wrong fact (U+FEFF is not a word break), and the issue only names NBSP, em space "and similar".
- AC2 checkout -f/--force, AC3 switch, AC4 stash drop/clear, AC5 clean force after a path, AC6 `--worktree` abbreviations, AC7 `--pathspec-from-file`, AC8 100000 NBSP over stdin, AC10 Bash `\`+LF → met. Rows pass, BASE fails them, and the fuzz and split checks agree.
- AC9 everyday git stays allowed and existing rows are unchanged → met. 0 test lines were removed. `git<NBSP>status`, `git -C a<NBSP>b status`, `git stash<NBSP>pop`, `git checkout<NBSP>main`, `git switch<NBSP>main`, `git commit -m "fix<NBSP>reset --hard"`, `git log --grep=a<NBSP>b` and `git -c a=b<NBSP>c log` all allow on both tools.
- No BASE ask becomes an allow (fail-closed rule) → met, apart from the AC10 cases the spec asks for, which were checked as correct above.
- Changed row 1, U+FEFF dropped from the `git -C x`/`--no-pager` + S + `reset --hard` sameAsk loop → **correct**.
  - Neither shell splits at U+FEFF (tokenizer check above), so git really receives `-C "x<FEFF>reset" --hard`. It fails with an unknown option and nothing is lost.
  - BASE also allows both forms (spawned check), so this is not an ask→allow.
  - `git -C a<FEFF>b reset --hard` (U+FEFF inside a value) still asks and has a row.
- Changed row 2, `78 ideographic-space git -C x status repeated` changed from allow to ask (too complex) → **correct**.
  - The row was added in round 1, not in BASE, so no existing allow row changed.
  - BASE also answers ask (spawned check, 249-266 ms).
  - On the original text the 500 KB input is one ASCII word, so the scan fails closed before the view runs. That is a false ask only on a pathological input. Short Unicode-spaced commands (`git<NBSP>status`) still allow.

## Findings
- none

## Minor
- work/78/plan.md:18,40: AC1 and the scope line still list U+FEFF as a PowerShell word break. The code and tests are right. The SM may want to correct the plan text so a later reader does not restore the FEFF row.
- work/78/design.md:3: still says JS `\s` "already includes the Unicode spaces (... U+FEFF)" as the word-break set. That is out of date now that the break set is PS_BREAKS.
- hooks/guard.js:67: a force token anywhere later in the text makes `git clean <path>` ask (`git clean -n src; tail -f log`). This false ask was accepted in round 1 and is still there. It does not block.

## Knowledge candidates
- PS space view: a same-length copy of the command in which every PowerShell word-break character (U+00A0, U+0085, U+1680, U+2000-200A, U+2028/2029, U+202F, U+205F, U+3000, but not U+FEFF) is replaced by a space. The git scan chain runs on it only when the original text gave no reason, so its asks are added to the original ones (seen: hooks/guard.js:264-272).
- PowerShell word breaks: confirmed again with `[PSParser]::Tokenize` on Windows PowerShell 5.1. U+FEFF, U+200B and U+180E are not breaks (seen: review #78 round 2, `r78b/tok.ps1`).
- No ask→allow fuzz: random git commands with Unicode and ASCII separators, compared between the BASE and HEAD guard in-process. Any ask→allow must be explained by real shell semantics, such as Bash `\`+LF joining (seen: review #78 rounds 1-2).

## Out of scope
- `git checkout <a> <b> -f`, `git checkout --pathspec-from-file`, `git switch -C` / `git checkout -B` and quoted option words still get no decision. These gaps predate this change and are already listed in plan.md, design.md and implement.md.
- `git reset<FEFF>--hard` and `git clean<FEFF>-f` ask through the `\s`-based rule regexes even though no shell splits there. This false ask predates the change (BASE asks too).
