# Review #78
VERDICT: changes-requested

## Checks
- `node --test hooks/guard.test.js` (worktree) → 931 tests, 931 pass, 0 fail (91.4 s). No lint or build in the repo.
- Same test file run against the BASE guard (`GUARD_SCRIPT=<BASE guard.js>`, #78 rows only) → every new #78 ask/sameAsk/timing row fails on BASE, including both 100000-NBSP spawned rows (AC8). So the regression tests exercise the changed paths.
- `git diff BASE...HEAD -- hooks/guard.test.js` → 65 added, 0 removed lines (no existing row edited).
- Stdin chunk boundary check (scratchpad `chunk.js`): the hook is spawned and stdin is written in two pieces, split inside a 2-byte NBSP or a 3-byte U+3000/U+2003 (with a 150 ms pause). This covers `git clean<S>-f`, `git -C x<NBSP>reset --hard`, `git stash<U+2003>drop` and the 100000-NBSP form, on both tools. BASE: allow every time. New: ask every time. The `setEncoding('utf8')` fix works.
- 500 KB timing (scratchpad `timing.js`, spawned hook, both tools, 18 hostile inputs: clean path plus long `-letters` run, repeated ` -`, restore/switch backslash-newline runs, 500 KB U+FEFF after `-C`, repeated `git<NBSP>`, `git -c<NBSP>`, NBSP-padded stash, `--w`, `--pathspec-from-file`, 3-byte-space walk, quoted mention) → max 433 ms (Bash, `rep('git switch \\\n-q ')`), all others 78–314 ms, the same range as BASE.
- Everyday git, in-process on both tools: `git checkout feature`, `checkout -b`, `checkout -`, `checkout -t`, `switch main|feature|-c|-|--track|--detach|-C`, `stash`, `stash pop|push -m|-u|list|apply|show -p|branch`, `clean -n|-nd|-n src|--dry-run src|-ndx build`, `restore --staged|-S a.js`, `restore --staged .`, `restore --staged --pathspec-from-file=list.txt`, chained `stash && pull && stash pop`, `git -C x<NBSP>status` → all allow (no new asks). `git checkout feature -- src/a.js` asks, as it did on BASE.
- Ask→allow fuzz, BASE vs new, in-process (scratchpad `fuzz.js`, 40000 random git commands × 2 tools, separators include U+00A0/2003/3000/FEFF/0085/2028/1680/202F/tab in every position) → 504 commands that BASE asked on now get no decision (details under Findings). An ASCII-only run (60000 cases) → 273 more, all from the AC10 backslash change. I checked them: Bash really does join the lines there, so the new result is correct, except for the `\`+CRLF form (Minor 1).
- PowerShell tokenizer (`[PSParser]::Tokenize`, Windows PowerShell 5.1) on `git -C x<S>reset --hard` → splits at U+00A0, U+0085, U+2003, U+3000, U+2028, U+1680, U+202F. Does not split at U+FEFF, U+200B, U+180E.

## Spec
- AC1 Unicode spaces on `-C x`/`--no-pager` + S + `reset --hard`, stash/checkout NBSP → met (guard.js:161-165, 173, 182, 226, 346, 356, 364; sameAsk loop in the #78 block). The broader plan scope ("the Unicode spaces PowerShell's tokenizer reads as word breaks") → **partial**: U+0085 is missing (Important finding 2).
- AC2 `checkout -f/--force`, also after one commit-ish → met (guard.js:82-83, 89-96; #78 checkout rows).
- AC3 `switch --discard-changes/-f/--force` → met (guard.js:32, 146-158; switch rows).
- AC4 `stash drop/clear` → met (guard.js:33; stash rows).
- AC5 clean force after a path → met (guard.js:49-57, 67, 294; sameAsk clean rows).
- AC6 `--worktree` abbreviations → met (guard.js:131; restore rows).
- AC7 `--pathspec-from-file` → met (guard.js:132; pathspec rows).
- AC8 spawned 100000 NBSP → met (guard.js:1117-1118; two sameAsk rows, which fail on BASE; my split-write check also passes).
- AC9 everyday allow + existing suite unchanged → met (allow rows; 931/931; no test lines removed; my wider everyday list stays allow).
- AC10 Bash `restore \`+LF → met (guard.js:105-108; CONT rows).
- "No ask from BASE may become an allow" (fail-closed rule and the review focus) → **wrong** (Critical finding 1).

## Findings
- [Critical] hooks/guard.js:173, 226, 346, 356, 364. Splitting git words at Unicode spaces turns BASE asks into allows whenever such a character sits inside an option value. The walk then reads the second half of the value as the subcommand and stops (`return 'sub'`) before it reaches the real subcommand. Verified (spawned hook, both tools, BASE ask → new allow):
  - `git -C my<U+00A0>dir reset --hard`
  - `git -c user.name=John<U+00A0>Doe push --force`
  - `git -C a<U+00A0>b clean -fd`
  - `git -C a<U+00A0>b checkout .`
  - `git --git-dir a<U+00A0>b reset --hard`
  - `git -C a<U+3000>b push origin main`
  - `git -C a<U+FEFF>b reset --hard`

  On Bash none of these characters is a word break, so the dangerous command really runs without a prompt. On PowerShell, U+FEFF is not a word break either (tokenizer check above), so `git -C a<U+FEFF>b reset --hard` really runs there too. 504 of 80000 fuzz cases go from ask to allow.
  → Fix: keep the BASE ASCII split for the scan of the original text and add the Unicode split as an extra view, so asks are a union and never lost. For example, in gitAsk also run gitScan on a same-length "PowerShell space view" (each PowerShell word-break character, U+0085 included, replaced by `' '`), only when it differs from the text, and keep `isSpace` in gitWordEnd, walk and wordScan. Add rows: `git -C my<NBSP>dir reset --hard` and `git -c user.name=John<NBSP>Doe push --force` must ask on both tools. (confidence 90)
- [Important] hooks/guard.js:161-165 (and the `\s`-based rule regexes and nextWord/restoreWord). U+0085 (NEL) is a PowerShell word break (verified with PSParser) but is neither in `isGitSpace` nor in JS `\s`. So on PowerShell, `git -C x<U+0085>reset --hard`, `git reset<U+0085>--hard`, `git clean<U+0085>-f`, `git stash<U+0085>drop` and `git checkout<U+0085>-f main` all still get no decision. The plan scope says Unicode spaces are "the ones PowerShell's tokenizer reads as word breaks". design.md narrowed that to "exactly the JS `\s` set" and assumed U+FEFF is a break and U+0085 is not; both assumptions are wrong.
  → The view from the Critical fix covers this if it maps U+0085 to `' '`. Add U+0085 rows (ask on PowerShell) to the #78 block. (confidence 85)

## Minor
- hooks/guard.js:107: restoreWord treats `\`+CR+LF as a Bash continuation. Bash only joins `\`+LF, and joinContinuations (guard.js:245) also treats CRLF as a continuation only on PowerShell. Bash reads `\`+CR as an escaped CR, so this is harmless today (the real command is `git restore ... $'\r'`). It is still the only ASCII ask→allow the fuzz found that does not follow Bash's rules. Drop the CRLF branch for Bash.
- hooks/guard.js:67: a force token anywhere later in the text makes `git clean <path>` ask, including other commands: `git clean -n src; tail -f log`, `git clean -n src && grep -f pats x`, `git clean -n src` + newline + `docker rm -f c`. This is a false ask the design accepts. Noting it because `tail -f` and `rm -f` are common after a dry run.
- hooks/guard.js:160: the comment says "exactly the JS `\s` set (PowerShell also splits words at Unicode spaces such as NBSP)". After the fix it should name the PowerShell set (U+0085 yes, U+FEFF no).
- hooks/guard.js:94: forceWord builds a `new RegExp` for every option word. That is cheap at the 12-word cap, but `l.search(/[bB]/)`-style fixed regexes per value letter would be simpler.

## Knowledge candidates
- PowerShell word breaks: the PowerShell tokenizer splits words at U+00A0, U+0085 and the Unicode separator categories (U+1680, U+2000-200A, U+2028/2029, U+202F, U+205F, U+3000), but not at U+FEFF, U+200B or U+180E (seen: `[PSParser]::Tokenize`, Windows PowerShell 5.1, review #78).
- No ask→allow: a guard change must never turn an ask that BASE gives into no decision; new parsing views are added as extra scans (union), not as replacements (seen: review #78 focus; gitAsk's original/joined/quote-idiom views, guard.js:263-271).
- Scan views (gitAsk): the git scan runs on the original text, then on the continuation-joined view, then on the quote-idiom view, and the first reason wins (seen: hooks/guard.js:262-271).

## Out of scope
- `git checkout <a> <b> -f`, `git checkout main a.js`, quoted option words (`git clean "-f"`), `git checkout --pathspec-from-file`, and `git switch -C` / `git checkout -B` get no decision. These are pre-existing and already listed in plan.md and design.md.
- In `sh -c "..."` forms, BASE asked "too complex" when a Unicode space inside the quotes hid the closing quote. The new split resolves these to the real (harmless) command, which is correct.
