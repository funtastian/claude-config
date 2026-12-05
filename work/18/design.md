# Design #18

## Constraints
- The deny and ask regexes and their reason texts stay as they are (hooks/guard.js:7-27; plan Assumptions). Only the text they are matched against changes.
- The stdin/stdout contract stays: invalid JSON, empty or missing `tool_input.command` give no stdout and exit 0 (hooks/guard.js:36-39, AC7). Deny is checked before ask (hooks/guard.js:40-41).
- guard.js must stay one self-contained file with no local `require`: cloud/setup.sh:16 fetches only `hooks/guard.js`, and the PC runs it straight from `hooks/` (README.md:20). A second module could be missing on a cloud box, and then the hook would crash.
- cloud/doctor.sh:38 sends `{"tool_input":{"command":"git push --force"}}` with no `tool_name` and expects `ask`, so a missing `tool_name` means Bash quoting.
- Tests use `node:test` + `node:assert`, spawn the script with `spawnSync(process.execPath, [script], { input, encoding: 'utf8' })` (hooks/statusline.test.js:1-10). They live in `hooks/guard.test.js`, have no dependencies and run with `node --test hooks/` (AC9).
- Only syntax the current file already uses (CommonJS, `?.`, `??`; hooks/guard.js:38). The Node version on each machine is unknown.
- The guard fails closed (plan Assumptions): every unsure case, parse failure or internal error is judged on the original command text. It never falls back to allow.
- CONTEXT.md does not exist.

## Options
### Option A: Mask mentions per segment, with flow rules
Tokenize the command into pipelines and segments. In every segment whose command is a text command, remove the content of quoted arguments and heredoc bodies, but only if every later command in that pipeline is also a text command. Segments that are not text commands stay as they are. Then run today's regexes on the result.
Interface: `maskMentions(cmd, dialect) -> string`. Behind it: a tokenizer plus one rule per way output can reach an executor: pipes, `$( )` in an assignment or command position, `>(...)`, `printf -v`, variables run later (`X=...; $X`), a file written and then run (`printf '...' > x.sh; sh x.sh`), and function, alias, `hash -p` or PATH changes that redefine a text command earlier in the same call.
Trade-offs: it relaxes the most commands (`git add -A && git commit -m "..."` would pass), but each way text can flow into an executor needs its own rule, and a missing rule is a false negative. The plan puts false negatives first, and this has a large surface that is hard to review.

### Option B: All-or-nothing masking per command
Same tokenizer. Masking happens only when every command in the whole tool call, at every nesting level, is a text command. Then the content of quoted arguments and quoted heredoc bodies is removed and today's regexes run on that residual. If any command is not a text command, or anything is unsupported or malformed, the original text is judged as today.
Interface: `maskMentions(cmd, dialect) -> string | null` (null means "use the original"), plus `decide(text) -> [decision, reason] | null`.
Trade-offs: every flow from one command into another (files, variables, functions, aliases, PATH, `| sh`) is closed by construction, because a call made only of text commands has nothing that can run text. The safety argument comes down to one property: the scanner's quote and heredoc boundaries must never extend past the real shell's. Mixed calls such as `cd x && gh issue create --body "..."` keep today's decision (a false positive, which the plan accepts).

### Option C: Allow-list whole-command shapes with regexes
No tokenizer. A few anchored regexes recognize whole safe shapes (`^echo ('…'|"…")$`, `^cat > \S+ <<'EOF'\n…\nEOF$`, `gh … --body "$(cat <<'EOF'…EOF\n)"`, and so on). A match is allowed if the residual passes today's rules.
Trade-offs: the least code, but quoting with escapes (AC6), PowerShell `''`/backtick rules and heredocs inside substitutions are fragile in regex. Alternations of quoted strings backtrack badly on the 500 KB alternating-quote input (AC8c). Every new shape means a new regex.

## Decision
Option B, because it gives the deepest module with the smallest interface: one function turns a command into a residual or null, and everything else in guard.js is unchanged. Its fail-closed property is local and checkable: masking happens only when the whole call is text commands, so a review only has to check the quote, heredoc and comment boundaries. Option A's safety depends on listing every flow from one command into another; Option C cannot meet AC6/AC8 robustly.
Rejected: A, open-ended false-negative surface across segments. C, regex quoting is brittle and risks ReDoS on AC8c.

## Assumptions
- **The whole call must be text commands (narrower than the plan's pipeline rule).** A mention is relaxed only when every command in the tool call is a text command. This meets the plan's pipeline condition (`echo "rm -rf /" | grep rm` allowed, `| sh` denied) and adds more. Mixed calls like `echo "rm -rf /"; ls` or `git add -A && git commit -m "$(cat <<'EOF'…)"` keep today's decision. Reason: the plan's priority (false negatives are worse) and "when the guard cannot tell, keep today's decision". Text can reach an executor through files, variables, functions, aliases or PATH within one call. Every AC holds under this reading.
- **Text command recognition** (all conditions must hold, otherwise the segment is not a text command):
  - The name word is fully unquoted and literal, with no `\`, `$`, quotes or `=`. It is the first word of the segment: no leading assignment, redirect or keyword.
  - Bash names are matched with their exact case: `echo`, `printf`, `cat`, `grep`, `rg`, `findstr`, `git commit` (word 2 literally `commit`, so `git -c … commit` does not count), and `gh issue|pr create|edit|comment` (fixed word positions).
  - PowerShell names are case-insensitive: `echo`, `cat`, `Write-Output`, `Write-Host`, `Select-String`, `grep`, `rg`, `findstr`, `git commit`, `gh …` as above.
  - Exclusions: `printf` with any argument starting with `-v` (it assigns a variable; a subscript like `a[$(…)]` runs code), and `rg` with any argument starting with `--pre` (it runs a program).
- **Bash: what is modelled exactly:**
  - Unquoted `\` escapes the next character, including a newline continuation.
  - `'…'` has no escapes. In `"…"`, `\` skips the next character.
  - `#` at the start of a word starts a comment that runs to the end of the line. Comment text stays in the residual, so it keeps today's decision.
  - Separators are `;`, `&&`, `||`, `|`, `|&`, `&` and newline.
  - Redirect operators that contain `&` (`>&`, `<&`, `&>`, `&>>`, `2>&1`) are redirects, not separators.
  - `$( … )` opens a nested list, unquoted or inside `"…"`. It is scanned with fresh quoting and ends at the first unquoted `)` at its level.
  - Heredocs: `<<WORD` and `<<-WORD`. The delimiter is quoted if its word contains any quote or `\`. Bodies are read at the next unquoted newline at the same level. The body ends at a line exactly equal to the delimiter (leading tabs are stripped for `<<-`).
  - `<<<` is a here-string, so its word is an ordinary argument.
- **Unsupported, so the original text is used:**
  - Bash: `$'`, `${`, any backtick, any unquoted `(` or `)` not opening or closing a `$(` (this covers subshells, `<(`, `>(`, `$((`, extglob and `case`).
  - Bash heredocs: an unquoted heredoc body that contains `$(`, a backtick or `${`; entering `$(` while heredocs are pending; a level or the input ending with an unterminated quote, an open substitution or a pending heredoc; nesting deeper than 20.
  - PowerShell: `$(` anywhere, `${`, unquoted `(`, `)`, `{`, `}`, `@(`, `@{`, `<#`, `--%`, any Unicode quote U+2018–U+201E (PowerShell treats them as quotes), and a quote character that does not start a token (how PowerShell handles quotes in the middle of a bare word is unknown, so it is not modelled).
  - Any thrown error.
- **PowerShell: what is modelled exactly:**
  - `'…'` with `''` as an escaped quote.
  - `"…"` with a backtick escape and `""`.
  - An unquoted backtick escapes the next character.
  - `@'⏎…⏎'@` here-strings are literal. `@"⏎…⏎"@` here-strings are masked only if they contain no `$(` or `${` (otherwise unsupported). The close marker must start a line.
  - `#` comment at the start of a token. Separators are `;`, `|`, `&&`, `||` and newline.
  - A lone `&` (call or background operator) makes its segment a non-text command. `2>&1` and similar are redirects.
  - PowerShell has no nested parsing: no allow criterion needs it.
- **Unquoted heredoc bodies** without `$(`, a backtick or `${` count as literal input and are masked (`$var` expansion runs no code). This follows the plan's Scope "heredoc input of text commands".
- **Residual:**
  - Quoted spans keep their delimiters, and their content is removed (`"abc"` becomes `""`, `'abc'` becomes `''`).
  - In `"…"` the literal chunks are removed, but nested `$( … )` spans stay, each with its own masking.
  - Heredoc and here-string body lines are removed entirely, and the delimiter line stays.
  - Keeping the delimiters means the residual cannot create a new regex match across a removed span (for example `echo rm -rf "x"/` stays unmatched, as today).
- Errors: a JSON parse failure stays silent (AC7). An error in masking (including RangeError) means the original text is judged; it does not pass through. This changes hooks/guard.js:42 as plan Assumption line 69 asks.
- A missing or unknown `tool_name` means Bash quoting; only `"PowerShell"` selects PowerShell quoting.

## Terms
**Mention**: dangerous-looking text that is only data: the content of a quoted argument or heredoc body of a **text command**, in a tool call made only of **text commands**.
_Avoid_: string match, false hit

**Text command**: a command from a fixed list (`echo`, `printf`, `cat`, `grep`, `rg`, `findstr`, `git commit`, `gh issue|pr create|edit|comment`, `Write-Output`, `Write-Host`, `Select-String`) that only prints, searches or records its text arguments and never runs them.
_Avoid_: safe command, harmless command

**Residual**: the command text after **mentions** are removed. Today's rules are matched against it.

## Tasks
1. Create `hooks/guard.test.js`.
   - Add `GUARD = process.env.GUARD_SCRIPT || path.join(__dirname, 'guard.js')`.
   - Add `run(command, toolName = 'Bash')`, which spawns `GUARD` with `{tool_name, tool_input:{command}}` on stdin.
   - Add `decisionOf(r)`: `'allow'` when the status is 0 and stdout is empty, otherwise the parsed `permissionDecision`.
   - Add a table helper that creates one `test` per command.
   - Add the AC1 cases (the three mentions, expected allow) and the repro row `rm -rf /` (expected deny). Use real newlines for ⏎.
   - Confirm the AC1 tests fail against today's guard (red), and record this in implement.md.
   | files: hooks/guard.test.js | covers: AC1, AC9
2. Add baseline deny tables. They pass against today's guard and lock it before the refactor.
   - Every AC2 command (Bash and PowerShell), every AC3 command, and every AC6 command including the malformed ones.
   - The exact reason string for `rm -rf /`: `Blocked by guard hook: Recursive force delete of a root, home or wildcard path. If you really mean it, run it yourself.`
   | files: hooks/guard.test.js | covers: AC2, AC3, AC6, AC9
3. Add baseline ask and allow tables.
   - Every AC5 command (`git push --force && rm -rf /` expects deny).
   - Every AC7 command, plus an empty command, a non-JSON input (`{not json`) and input with no `tool_input.command`: each gives no stdout and exit 0.
   - The doctor.sh shape (no `tool_name`, `git push --force`) gives `ask`, with the reason `Guard hook: Force push rewrites remote history (use --force-with-lease if you must).`.
   | files: hooks/guard.test.js | covers: AC5, AC7, AC9
4. Add the seam in guard.js with no behavior change.
   - Extract `decide(text)`: deny list, then ask list, returning `[decision, reason]` or null, with today's reason strings.
   - Add `maskMentions(cmd, dialect)`, returning null for now.
   - Stdin handler: a JSON failure stays silent. `dialect = tool_name === 'PowerShell' ? 'ps' : 'bash'`. `text = (try maskMentions, catch → null) ?? cmd`. Then `decide(text)` and `respond`.
   - Update the header comment: errors in masking now mean the original text is judged.
   - Tasks 1–3 keep their state (task 1 still red).
   | files: hooks/guard.js | covers: AC6, AC7
5. Mask quoted arguments in Bash calls made only of text commands.
   - Build the Bash scanner (index-based, a single pass) with the modelled syntax and the unsupported list from Assumptions. In this task, treat `$(` and `<<` as unsupported.
   - Add `isTextCommand(words, dialect)` with the recognition rules and exclusions.
   - When every segment is a text command, return the residual. Stopping at the first non-text command is fine.
   - Red → green: the AC1 `echo` and `grep -n` rows, and these AC4 Bash items: the `gh … --body "never run…"` item, `git commit -m "never git push --force to main"`, `printf '%s\n' "rm -rf /"`, `echo ':(){ :|:& };:'`, `echo "git reset --hard"`, `echo '$(rm -rf / 2>&1)'`, `echo "rm -rf /" | grep rm` and `rg "Format-Volume" notes.md`.
   - Add fail-closed tests that expect deny (all denied today):
     - `echo "rm -rf /"; ls`, `X=1 echo "rm -rf / "`, `printf -v x 'rm -rf / '`, `rg --pre sh "rm -rf / "` and `"echo" "rm -rf / "`
     - `echo x # '⏎rm -rf /⏎echo '`, `echo $'a\'' ; rm -rf / ; echo 'b''`, `echo "${x:-rm -rf / }"` and `echo \"rm -rf / \"`
     - `echo "x" > >(sh) "rm -rf / "`, `git -c core.editor=x commit -m "rm -rf / "`, `echo rm -rf /` and `echo x # rm -rf /`
   - Tasks 2–3 stay green.
   | files: hooks/guard.js, hooks/guard.test.js | covers: AC1, AC4, AC6
6. Add Bash heredocs.
   - `<<` and `<<-`, quoted and unquoted delimiters, a queue of pending heredocs read at the next unquoted newline, and the exact delimiter line.
   - Quoted bodies are removed. Unquoted bodies are removed unless they contain `$(`, a backtick or `${` (then unsupported).
   - A pending heredoc at the end of input means unsupported. `<<<` is a plain argument.
   - Red → green: the AC1 heredoc row, the AC4 item `cat <<'EOF'⏎$(rm -rf / 2>&1)⏎EOF`, and an extra case `cat <<EOF⏎never run rm -rf / on a server⏎EOF` (allow).
   - Must stay deny: the AC3 heredoc items, AC6 `cat <<'EOF'⏎notes⏎EOF⏎rm -rf /`, `cat <<'EOF' && rm -rf /⏎notes⏎EOF` and `cat <<'EOF'⏎rm -rf /`, and extra cases `cat <<'EOF'⏎rm -rf / ⏎ EOF` and `cat <<'EOF' > x.sh⏎rm -rf / ⏎EOF⏎sh x.sh`.
   | files: hooks/guard.js, hooks/guard.test.js | covers: AC1, AC3, AC4, AC6
7. Add Bash `$( … )` recursion.
   - It applies unquoted and inside `"…"`. The nested list is scanned with fresh quoting and ends at the first unquoted `)`.
   - Every nested command must be a text command too. Nested spans stay in the residual with their own masking.
   - Unsupported: depth over 20, entering `$(` while heredocs are pending, and an unterminated substitution.
   - Red → green: the two AC4 items with `"$(cat <<'EOF'⏎…⏎EOF⏎)"` (`gh issue create` and `git commit -m`).
   - Must stay deny: AC3 `echo "$(rm -rf / 2>&1)"`, the AC3 `gh … --body "$(rm -rf / 2>&1)"` item, and extra cases `$(echo "rm -rf / ")`, `echo "$(echo "rm -rf / ")" | sh` and `echo "$(cat <<'EOF'⏎x⏎EOF⏎)"; rm -rf /`.
   | files: hooks/guard.js, hooks/guard.test.js | covers: AC3, AC4
8. Add PowerShell quoting.
   - The scanner for `dialect 'ps'`: sq with `''`, dq with backtick and `""`, unquoted backtick, `#` comments, separators, a lone `&` as a non-text command, redirects, and the PowerShell unsupported list.
   - Case-insensitive text-command names.
   - Treat `@'`/`@"` as unsupported in this task.
   - Red → green: the four AC4 PowerShell items.
   - Must stay deny: the PowerShell items of AC2, AC3 and AC6, plus extra cases:
     - `Write-Output 'abc’ ; Clear-Disk -Number 1 ; Write-Output 'x’ 'y'`
     - `$x = Write-Output "Clear-Disk -Number 1"; iex $x`
     - `Write-Output a'b ; Clear-Disk -Number 1 ; Write-Output 'c`
     - `Write-Output x <# ' #> ; Clear-Disk -Number 1 ; Write-Output '`
   - The Bash tables stay green.
   | files: hooks/guard.js, hooks/guard.test.js | covers: AC2, AC3, AC4, AC6
9. Add PowerShell here-strings.
   - `@'` and `@"`, each followed by a newline. The close marker `'@` or `"@` must start a line. The body is removed, and an `@"` body with `$(` or `${` means unsupported. A missing close marker means unsupported.
   - Red → green: an extra case `Write-Output @'⏎Clear-Disk -Number 1⏎'@` (allow; plan Assumptions on `@' '@`).
   - Must stay deny: AC3 `Write-Output @"⏎$(Clear-Disk -Number 1)⏎"@`, and an extra case `Write-Output @'⏎x⏎'@⏎Clear-Disk -Number 1`.
   | files: hooks/guard.js, hooks/guard.test.js | covers: AC3, AC4
10. Add the AC8 timing tests.
    - The three 500 KB inputs (a, b, c), each timed around `spawnSync`. Assert under 2000 ms and the decisions deny, allow and deny.
    - If a test is red, make the scanner linear: an index loop, no regex over quoted spans, residual built as an array of chunks.
    - Finally run `node --test hooks/guard.test.js` and `node --test hooks/` (exit 0).
    - Re-run the AC1 tests with `GUARD_SCRIPT` pointing at the base guard.js (`git show <base>:hooks/guard.js` into scratch) to confirm they fail there.
    | files: hooks/guard.test.js (hooks/guard.js only if red) | covers: AC8, AC9

## Coverage
Coverage: 9/9; unserved tasks: none

## Out of scope
- Relaxing mentions in mixed calls (for example `git add -A && git commit -m "…"`, `cd x && gh issue create …`) by allowing a list of passive non-text commands. This is a possible follow-up issue; it would need its own review of flows from one command into another.
- Today's rm and Remove-Item rules use `.*` followed by `dangerTarget` (hooks/guard.js:11-12). On a long command with many `rm -rf` occurrences this costs quadratic time. AC8's inputs do not hit it.
- PowerShell en-dash or em-dash parameters (`–Recurse`) are not matched by today's rules (hooks/guard.js:12).
- `Format-Volume`, `Clear-Disk` and `Initialize-Disk` match unanchored (hooks/guard.js:14). Kept as is; AC3's PowerShell denies rely on it.
- README.md:7 could mention how mentions are handled. Not required.
- #19 and #20 forms are untouched and must not get worse (they are not text commands, so they keep today's text).
