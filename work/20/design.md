# Design #20

## Constraints
- `hooks/guard.js` is one CommonJS hook file with no exports. Tests start it as a child process through `run()`/`table()` (guard.test.js:6-15), so the test surface is command in, decision out. New logic goes in guard.js. New tests go in guard.test.js and use `table()` (one `test()` per command, which AC10 needs).
- `decide()` runs the regex `deny` list, then `gitAsk` (guard.js:139-144). Deny beats ask (guard.test.js:74). The new check goes between the two.
- Masking runs before `decide()`, and when every command is a text command, the masked text is what gets judged (guard.js:483-484). Checked: no AC1-AC6 form survives masking. maskBash bails on `(` (281), on a backtick (292), and on a first word that is not a text command (199). maskPowerShell bails on `(` (404), and a quoted first word has `lit === null`, so it is not a text command (386). So these forms reach `decide()` as raw text. The new check sees whatever text `decide()` gets.
- Scope says everything denied or asked today keeps its decision (AC7, AC8). The `deny` regexes (guard.js:124-129), their reason strings and `gitAsk` stay byte-for-byte unchanged. The new check can only add denies. The exact-reason test for `rm -rf /` (guard.test.js:87-90) stays green because deny[0] still fires first.
- Explore's claims hold. dangerTarget's trailing class has no `)`, backtick or quote before the boundary (guard.js:10). deny[0] needs the flags right after `rm\s+`, so `rm"` and `--no-preserve-root -rf` fail. deny[2] needs `rd\s+/s` and a whitespace before the drive (guard.js:126). guard.test.js has no tests yet for `Start-Process`, `"rm"` or `(rm`.
- Every allow table and every ask table in guard.test.js must stay as it is. Checked: after masking, the only allow commands containing a delete word are `rm -rf ./build`, `rm -rf node_modules` and `echo "" | grep rm` (masked from guard.test.js:106). None has a target after it. No ask command contains a delete word.
- Linear time is required (#19 lesson): no regex with nested or overlapping quantifiers in the new code. Timing rows use 500 KB inputs with a 2 s limit (helpers `timed`/`timedRun`, guard.test.js:214-221 and 286-292).
- Dialects follow the convention written at guard.js:35. Bash: backslash escapes, backtick is substitution. PowerShell: backtick escapes, backslash is plain. The `ps` flag already reaches `decide()` (guard.js:484).
- Old rules are case-insensitive (`R()`, guard.js:11), so the new word classification is case-insensitive too.
- Test runner: `node --test` (plan Answers).

## Options
### Option A: widen the deny regexes
Keep the `deny` list as the only interface and rewrite entries 0-2:
- the command word can be quoted (`["']?(\S*/)?rm["']?`);
- lookaheads check that some option word in the segment has r/R and some has f/F (or the long forms);
- the target's trailing class gains `)`, backtick, quotes and `,`;
- the rd entry takes switches in any order, quoted drives, and comma/quote separators.

Files: hooks/guard.js (3 lines), tests.

Trade-offs: smallest diff and the closest fit to the existing pattern. But every "anywhere in the segment" lookahead rescans the segment for each candidate `rm`, so 500 KB of `rm rm rm ...` is quadratic. The flag classes need `[a-z]*r[a-z]*` shapes that backtrack. A regex cannot be dialect-aware about escapes, and rewriting entries 0-2 risks changing today's decisions (the scope bullet).

### Option B: structural command parser
A new parser with gitWordEnd-style words splits the text into commands and finds the command word at command position. It strips prefixes (`sudo`, `env`, `command`, `nice`, `timeout`, ...) and recurses into command strings (`bash -c "..."`, `cmd /c "..."`, `Start-Process -ArgumentList ...`, `$( )`, `( )`, backticks). Then it checks the arguments of `rm`/`rd`/`Remove-Item` exactly. Interface: `deleteDeny(text, ps)`.

Files: hooks/guard.js (large), tests.

Trade-offs: precise, with few false positives. But it is a second full parser, and it overlaps #18's segment splitting. Each wrapper must be listed (today `ssh host "rm -rf /"`, `mytool "rm -rf /"` and `xargs rm` are caught because the regex ignores structure). Recursing into nested strings with the right escaping is exactly where #19 needed 6 review rounds. Every gap in the wrapper list is a false negative.

### Option C: quote-transparent linear delete scan beside the regex list
One new function `deleteDeny(text, ps) -> reason | null`. `decide()` calls it after the regex `deny` loop. It reads the text once as a stream of words, without caring where commands start:
- quote characters, commas, `=`, parentheses, braces, redirects, separators and backticks are just word breaks, so words inside quotes and substitutions are seen;
- a delete word (`rm`, `rd`, `rmdir`, `Remove-Item`, path prefix and `.exe` allowed) anywhere opens a run for its kind;
- each later word marks the run recursive, force or target;
- a run that is complete for its kind denies.

Scoping is the only structural part. Separators close runs only in clean text: no escape, grouping, substitution, comment, heredoc or here-string, and balanced simple quotes. Otherwise a run reaches to the end of the text.

Files: hooks/guard.js (new section and 2 lines in `decide`), hooks/guard.test.js.

Trade-offs: deep (one small interface, all recursive-delete forms behind it), linear by construction, and it cannot lower today's decisions because the regexes stay. Prefixes, wrappers and subshells need no special cases. The cost is false positives in unclean text (accepted by the plan), and two detectors for `rm` (old regex and new scan).

## Decision
Option C. Its interface is one function taking the same `(text, ps)` as `gitAsk`, so it fits the existing pattern, and the regex list and `gitAsk` stay untouched, which gives the "same decision" scope bullet by construction. Being quote-transparent, it catches every wrapper the old regex catches plus the quoted, grouped and Start-Process forms, with no parser to evade. The only parsing (where a run ends) fails closed: anything not modelled widens the run to the end of the text.

gitWordEnd is not reused: it reads quotes, `$( )` and PowerShell `( )` as opaque parts of one word, while this check must see the words inside them. The new code reuses `isSpace` and gitWordEnd's dialect table for what counts as an escape.

Rejected:
- A: lookahead rescans make it quadratic, and it cannot model escapes.
- B: a second full parser that overlaps #18, where every wrapper it misses is a false negative.

## Assumptions
- Plan scope bullet "keeps the same decision" is read as monotone. The old deny regexes and `gitAsk` are unchanged, and the new check only adds denies. A command that is asked today and also contains a newly caught root delete becomes deny (deny beats ask, as guard.test.js:74 already pins).
- Plan "the guard treats Bash and PowerShell alike". Tests run rm forms under `Bash` and `Start-Process`/`Remove-Item` forms under `PowerShell`. The AC5 rows and the AC1 `Start-Process` row run under both tools, because the scan's clean-text rule is dialect-specific and both must deny.
- AC9's list is unchanged. Task 6 adds compound allow and ask rows that pin the scope bullet "ordinary deletes of non-root paths keep passing through" once runs close at separators.
- The plan already accepts false positives that come from widening. In unclean text, a run started by `rm` sees every later word. For example `"rm" -f x; grep -r y .` with quotes balanced is clean and passes, but `rm -f $(x); grep -r y .` denies.
- rd runs use the target set without the `/`-leading entries (`/`, `/*`, `/c`, `/c/`), because cmd reads `/x` as a switch. This also avoids `cmd /c` tripping a run.
- If #18 changes `decide()` to judge per segment, `deleteDeny` must still get the whole command text, because unclean runs cross separators on purpose. This item's rows then guard #18.

## Terms
- **Delete word**: a word whose basename (after the last `/` or `\`, with a trailing `.exe` removed, case-insensitive) is `rm` (kind rm), `rd` or `rmdir` (kind rd), or `remove-item` (kind ri).
- **Run**: the words after a delete word that are checked for that kind's recursive flag, force flag and target. At most one open run per kind. A delete word of a kind that already has an open run keeps the existing run, which has seen a superset of the words.
- **Short option word**: a word that starts with exactly one `-` (not `--`) and is at least 2 characters long.
- **Target**: a word equal (case-insensitive) to one of `/`, `/*`, `~`, `~/`, `$HOME`, `*`, `.`, `..`, `$env:USERPROFILE`, `$env:HOMEDRIVE`, `/c`, `/c/`, or a drive `X:`, `X:\`, `X:/`. This is the same list as dangerTarget (guard.js:10).
- **Clean text**: text where separators can be trusted (definition in task 6). **Whole-text mode**: the mode for text that is not clean, in which no run ever closes.

## Tasks
1. **Regression and core.** First add a deny table with the four rm rows of AC1 (`(rm -rf /)`, `rm --no-preserve-root -rf /`, `"rm" -rf /`, `'rm' -rf /`) and check that it is red. Then make it green.
   - Add the seam `deleteDeny(text, ps)` in a new `// ---- recursive delete scan` section after the `deny` array.
   - Change `decide()`: after the regex loop, a non-null reason gives `['deny', 'Blocked by guard hook: <reason>. If you really mean it, run it yourself.']`. An exception thrown by `deleteDeny` is caught and answered with deny using the rm reason (fail closed: a crash would otherwise mean no decision).
   - Behind the seam, use one linear pass in whole-text mode (no run ever closes) and words as plain `slice`s (no unescaping).
   - Word breaks: JS whitespace (`\s`), `"`, `'`, U+2018 to U+201E, `,`, `=`, `;`, `&`, `|`, `(`, `)`, `{`, `}`, `<`, `>` and the backtick. `\`, `/`, `:`, `$`, `*`, `.` and `~` are word characters.
   - Only kind rm in this task. Recursive: a short option word that contains `r`/`R`. Force: one that contains `f`/`F`. `--` words count as neither here; task 3 handles them. Deny when recursive, force and a target have all been seen in the run, in any order, after the delete word.
   - The reason is the deny[0] string 'Recursive force delete of a root, home or wildcard path' (a literal in the kind table; the deny array is not edited).
   - No regex in the loop. Classification uses string methods or anchored fixed patterns only.
   - Rows in the same task, all Bash: the AC2 rm rows (`$(rm -rf /)`, `` `rm -rf /` ``, `(rm -rf /*)`, `(rm -rf ~)`, `(rm -rf $HOME)`, `echo ok && (rm -rf /)`, `bash -c "(rm -rf /)"`), the AC4 rows `"rm" -fr ~`, `'rm' -r -f $HOME`, `"/bin/rm" -rf /`, `("rm" -rf /)`, and all five AC6 rows.

   | files: hooks/guard.js, hooks/guard.test.js | covers: AC1, AC2, AC4, AC6, AC10
2. **Pin today's decisions.** Add the exact AC7 list as a deny table (Bash, and `Remove-Item -Recurse -Force C:\` under PowerShell), the AC8 list as an ask table, and the AC9 list as an allow table (`Remove-Item -Recurse -Force .\dist` and `Start-Process ...C:\temp\build` under PowerShell, the rest under Bash). These pass as soon as they are added and guard the later tasks. | files: hooks/guard.test.js | covers: AC7, AC8, AC9
3. **Long rm options.** In an rm run, a `--` word whose name (after `--`) is a non-empty prefix of `recursive` counts as recursive, and a non-empty prefix of `force` counts as force. `--no-preserve-root` and `--` count as neither. Red rows: the whole AC3 list (Bash) and the AC4 row `"rm" --recursive --force /*`. | files: hooks/guard.js, hooks/guard.test.js | covers: AC3, AC4, AC10
4. **rd/rmdir kind.**
   - Recursive: a word starting with `/` that has a `/`-separated component equal to `s` (case-insensitive), so `/s`, `/S`, `/s/q` and `/q/s` all count.
   - No force flag is needed. Deny on recursive plus a target, using the target set without its `/`-leading entries.
   - The reason is the deny[2] string 'Recursive delete of a drive root'.
   - Red rows, each under both PowerShell and Bash: the AC1 row `Start-Process cmd -ArgumentList "/c rd /s /q C:\"` and the seven AC5 rows.

   | files: hooks/guard.js, hooks/guard.test.js | covers: AC1, AC5, AC10
5. **Remove-Item kind.** Take a short option word and use its name (after the `-`, up to the first `:`, lowercased). It is recursive if the name is a non-empty prefix of `recurse`, and force if it is a non-empty prefix of `force`. Deny on recursive, force and a target, with the deny[1] reason 'Recursive force Remove-Item of a root, home or wildcard path'. Red rows (PowerShell): `(Remove-Item -Recurse -Force C:\)` and `$(Remove-Item -Recurse -Force ~)`. | files: hooks/guard.js, hooks/guard.test.js | covers: AC2, AC10
6. **Runs close at separators in clean text.**
   - **Clean text.** Before the scan, one linear pass decides whether the text is clean. It is not clean if it contains any of:
     - a backtick, `(`, `)`, `{`, `}`, `#`, `<<` or `--%`;
     - `$'`, `@'` or `@"`;
     - U+2018 to U+201E;
     - in Bash only, `\`;
     - an unterminated quote.

     For this pass a `'` or `"` opens a quote that only the same character closes, so `''` and `""` read as close plus open.
   - **When runs close.** In clean text, the scan tracks the same quote state. A separator outside quotes closes the open runs:
     - Bash: `;`, `&`, `|`, newline;
     - PowerShell: `;`, `&`, `|`, but not newline, because PowerShell continues a line after a trailing `,` or `|`;
     - rd runs ignore `;`, because cmd reads `;` as a delimiter;
     - an `&` directly next to `<` or `>` is part of a redirect and is not a separator.

     Text that is not clean keeps whole-text mode.
   - **Red rows.** Allow (Bash): `rm -f out.txt && grep -rn TODO .` and `rm -f a.log; cp -rf src/x .`. Ask (Bash): `git rm -r --cached . && git add . && git commit -m "untrack" && git push -f`.
   - **Fail-closed deny rows** (must stay deny):
     - Bash: `"rm" -rf "a;b" /`, `"rm" -rf a\;b /`, `"rm" -rf $(cd x; pwd) /`, `"rm" -rf x \` + NL + `/`, `cat <<EOF` + NL + `'` + NL + `EOF` + NL + `"rm" -rf ' ; ' /`, `echo x # '` + NL + `"rm" -rf ' ; ' /`;
     - PowerShell: `Remove-Item -Force x,` + NL + `C:\ -Recurse` and `"rm" -rf \u2018a;b\u2019 /`.

   | files: hooks/guard.js, hooks/guard.test.js | covers: AC8, AC9, AC4
7. **Timing rows.** Add a helper `scanTimed(name, command, expected, toolName = 'Bash')` shaped like `timedRun` (spawnSync timeout 10000, under 2 s, title prefix "delete scan timing"). Rows, with KB500 = 500 * 1024:
   - Bash: `'"rm" x '.repeat(KB500/7)` gives allow.
   - Bash: `'"rm" -f x; '.repeat(KB500/11) + '"rm" -rf /'` gives deny.
   - Bash: `'('.repeat(KB500) + '"rm" -rf /'` gives deny.
   - Bash: `'"rm" -rf "' + ';'.repeat(KB500) + '" /'` gives deny.
   - Bash: `'"rm" -' + 'r'.repeat(KB500) + ' x'` gives allow.
   - Bash: `'"rm" -rf ' + 'a'.repeat(KB500)` gives allow.
   - Bash: `'\\'.repeat(KB500) + ' "rm" -rf /'` gives deny.
   - PowerShell: `'Start-Process cmd -ArgumentList ' + '"/q",'.repeat(KB500/5) + '"/c rd /s /q C:\\"'` gives deny.
   - PowerShell: `'Remove-Item -Force x' + ' ; y'.repeat(KB500/4)` gives allow.

   Do not use inputs that repeat `rm -<letters>`, `Remove-Item` or `rd /s` unquoted. Those time the unchanged old regexes (see Out of scope), not this check. | files: hooks/guard.test.js | covers: AC1, AC4, AC5, AC10

## Coverage
Coverage: 10/10; unserved tasks: none

## Out of scope
- The unchanged deny regexes are super-linear on hostile input. Examples: deny[0] on `rm -` + 500 KB of `r` (nested `[a-zA-Z]*r[a-zA-Z]*f`), or many `rm -rf x` with no target (`.*` per occurrence), guard.js:124. deny[1] has a `(?=.*-Recurse)` per `Remove-Item` occurrence (guard.js:125), and deny[2] has `.*` per `rd /s` (guard.js:126). A hook that hangs past its timeout gives no decision. This needs a follow-up item.
- The old deny regexes cross separators (guard.js:124-126, `.*` to end of line), so `rm -rf build && cd ..` is denied today. That is kept by design.
- Target spellings no rule catches: `//`, `/.`, Bash `\/`, `~\`, `./*`, `\` (rd on the current drive root), `${HOME}` (plan already lists the last one), guard.js:10.
- Not recognized by either rule:
  - PowerShell en/em-dash parameters (`–Recurse`);
  - the Remove-Item aliases `ri`, `del` and `erase`;
  - splatted parameters (`Remove-Item @p C:\`);
  - targets that come from pipes or variables (`echo / | xargs rm -rf`).
- gitRules `.*` is not charged to the budget (guard.js:17, 24-25). Explore already noted this; it is not touched here.
