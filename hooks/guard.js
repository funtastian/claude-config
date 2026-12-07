#!/usr/bin/env node
// PreToolUse guard for Bash and PowerShell tool calls (cross-platform: runs under Node on Windows, macOS and Linux).
// - Catastrophic commands (wiping a drive, home folder, everything) are denied outright.
// - Risky-but-sometimes-legit commands (push to main, force push, hard reset) make Claude ask first.
// Anything else passes through untouched. Invalid input (bad JSON, no command) → pass through (exit 0, no output).
// Text that only *mentions* a dangerous pattern (quoted arguments and heredoc bodies of print/search commands) is masked out
// before matching, but only when every command in the call is such a text command. An error while masking means the
// original command text is judged (fail closed); it never turns into a pass-through.
// Recursive deletes (rm, rd/rmdir, Remove-Item and its aliases ri/del/erase, find -delete, cmd del /s of a drive root, Bash for / piped while loops with a target list, and rm/Remove-Item fed by an earlier pipeline stage or find run) of a root, home or wildcard target are found only by a word scan (deleteDeny, no regex); text the scan cannot model is scanned as a whole (fails closed).

const R = (s) => new RegExp(s, 'i'); // PowerShell -match is case-insensitive

// ---- git global options ------------------------------------------------------------------------------------------
// `git -C <dir> -c k=v --git-dir=.. --no-pager ... <subcommand>`: one linear left-to-right scan walks the words after `git`, skips
// options and their values and tests the risky-subcommand rules at every word where the subcommand could start (an option value
// may also be read as the subcommand: fail closed). The word scan is linear and charged to a budget; the push rules look ahead in a
// per-text table built in one pass (linear too). Quotes, backslash, backtick, $( ) and PowerShell ( ) are
// read as opaque parts of a word; anything that cannot be parsed, more than 12 options, or a runaway amount of scanning means
// "too complex to check" and asks.
const GIT_TOO_COMPLEX = 'git command too complex to check (too many global options or an unparseable option value)';
const MAX_GIT_OPTIONS = 12;
// Rules tested at a word position (sticky), each with its reason. Shared reasons with the plain form are unchanged.
// The two push rules (force, main/master) come first in gitScan, with a lookahead table instead of `.*`.
const gitRules = [
  [new RegExp(String.raw`reset\s+--hard\b`, 'iy'), 'git reset --hard discards uncommitted work'],
  // --hard / --merge / --keep anywhere in reset's own arguments (the rule above keeps its reason for the forms it already matched).
  [/reset\s/iy, 'git reset --hard discards uncommitted work', false, (text, end, ctx) => ctx.tokenBetween(RESET_HARD_TOKEN, end - 1, ctx.argEnd(end)),
    ['reset'], (text, end, ctx) => ctx.wordBetween(RESET_HARD_WORD, end - 1, ctx.argEnd(end))],
  [/reset\s/iy, 'git reset --merge / --keep discards uncommitted work', false, (text, end, ctx) => ctx.tokenBetween(RESET_MERGE_TOKEN, end - 1, ctx.argEnd(end)),
    ['reset'], (text, end, ctx) => ctx.wordBetween(RESET_MERGE_WORD, end - 1, ctx.argEnd(end))],
  [/clean\s/iy, 'git clean -f permanently deletes untracked files', false, (text, end, ctx) => cleanForces(text, end, ctx),
    ['clean'], (text, end, ctx) => cleanForces(text, end, ctx, true)],
  // Case-sensitive on purpose: -D force-deletes, lowercase -d is the safe delete (and only a lowercase `git`).
  [new RegExp(String.raw`branch\s+(?:-D\b|"-D"|'-D')`, 'y'), 'Force-deleting a branch', true, null, ['branch'], branchForceRead],
  [new RegExp(String.raw`(checkout|restore)\s+(--\s+)?(?:\.|"\."|'\.')(\s|$|\)|")`, 'iy'), 'Discarding all local changes', false, null, ['checkout', 'restore'], dotDiscardRead],
  // No rule for `checkout -B` / `switch -C` (branch reset): the reflog keeps the old tip and the working tree is untouched; a force flag still asks.
  [/checkout\s/iy, 'Discarding local changes to files', false, (text, end, ctx) => checkoutDiscards(text, end, ctx),
    ['checkout'], (text, end, ctx) => checkoutDiscards(text, end, ctx, true)],
  [/restore\s/iy, 'Discarding local changes to files', false, (text, end, ctx) => restoreDiscards(text, end, ctx),
    ['restore'], (text, end, ctx) => restoreDiscards(text, end, ctx, true)],
  [/switch\s/iy, 'git switch --discard-changes / --force discards local changes', false, (text, end, ctx) => switchDiscards(text, end, ctx),
    ['switch'], (text, end, ctx) => switchDiscards(text, end, ctx, true)],
  [/stash\s+(?:(?:drop|clear)\b|"(?:drop|clear)"|'(?:drop|clear)')/iy, 'git stash drop / clear permanently deletes stashed changes', false, null, ['stash'], stashDropRead],
];
// Argument readers for the rules above: read the words after the keyword (at most MAX_GIT_OPTIONS of them; needing more fails closed
// and the rule fires). A word ends at whitespace or a command separator; a separator or the end of the text ends the arguments.
const isSep = (c) => c === ';' || c === '&' || c === '|' || c === '(' || c === ')' || c === '<' || c === '>';
function nextWord(text, i) {
  const n = text.length;
  // Same whitespace class as the regex rules (`\s`).
  while (i < n && /\s/.test(text[i])) i++;
  if (i >= n || isSep(text[i])) return null;
  let e = i;
  while (e < n && !/\s/.test(text[e]) && !isSep(text[e])) e++;
  return [i, e];
}
const shortLetters = (w) => { const m = /^-([a-zA-Z]*)/.exec(w); return w[1] !== '-' && m ? m[1] : null; };
// A clean force token: one whitespace char, then `--force` or `-` + letters other than f/F + f/F (a short group holding f), or the same as a
// whole quoted word ("-f", '-fd', "--force") ending at whitespace, a separator, a quote or the end.
const CLEAN_FORCE_TOKEN = /\s(?:--force|-[a-eg-zA-EG-Z]*[fF]|(?:"--force"|"-[a-eg-zA-EG-Z]*[fF][a-zA-Z]*"|'--force'|'-[a-eg-zA-EG-Z]*[fF][a-zA-Z]*')(?![^\s;&|()<>"']))/y;
// Same for checkout, plus the whole-word quoted forms ("-f", '-f', "--force", '--force') ending at whitespace, a separator or the end.
const CHECKOUT_FORCE_TOKEN = /\s(?:--force|-[a-eg-zA-EG-Z]*[fF]|(?:"-f"|'-f'|"--force"|'--force')(?![^\s;&|()<>]))/y;
// reset: --hard, --merge or --keep (plain or as a whole quoted word) after one whitespace char.
const RESET_HARD_TOKEN = /\s(?:--hard|"--hard"|'--hard')(?![^\s;&|()<>"'])/iy;
const RESET_MERGE_TOKEN = /\s(?:--(?:merge|keep)|"--(?:merge|keep)"|'--(?:merge|keep)')(?![^\s;&|()<>"'])/iy;
// Per text, the shared end of a git subcommand's own arguments: nextTerm[p] = the first unhidden (outside a quote) argument end at or
// after p: a line end (not a continuation of the tool's dialect), `;`, `|`, `&` (not part of a redirection like 2>&1, >&2, &>x), or a `#`
// after whitespace. Redirections (`<`, `>`) do not end the arguments. Two readings, each in linear passes: the plain reading (every quote
// char toggles, escapes ignored; an unterminated quote hides the separators after it: fails closed) and the shell reading (an escape char
// escapes the next char, so an escaped quote or separator hides nothing and opens nothing; PowerShell block comments hide their text).
// The end is the later of the two, so no argument end the plain reading gave is ever lost.
function termTable(text, ps, hidden, run) {
  const n = text.length;
  const nextTerm = new Int32Array(n + 1).fill(n);
  for (let p = n - 1; p >= 0; p--) {
    const c = text[p];
    let term = false;
    if (!hidden[p]) {
      if (c === '\n' || c === '\r') {
        // a continuation: Bash backslash + LF; PowerShell backtick + LF or CR LF (odd-length run of the escape char)
        let cont = false;
        if (c === '\n') cont = (run[p] % 2 === 1) || (ps && text[p - 1] === '\r' && p >= 2 && run[p - 1] % 2 === 1);
        else cont = ps && text[p + 1] === '\n' && run[p] % 2 === 1;
        term = !cont;
      } else if (c === ';' || c === '|') term = true;
      else if (c === '&') term = !(text[p - 1] === '<' || text[p - 1] === '>' || text[p + 1] === '>');
      else if (c === '#') term = p === 0 || /\s/.test(text[p - 1]);
    }
    nextTerm[p] = term ? p : nextTerm[p + 1];
  }
  return nextTerm;
}
// Shell reading: hidden[p] = 1 for chars inside quotes, escapes and the char they escape, PowerShell block comments, and the text of
// command substitutions ($( ), Bash backticks, PowerShell ( )), so a separator inside one does not end the outer command's arguments.
function shellHidden(text, ps) {
  const n = text.length;
  const esc = ps ? '`' : '\\';
  const hidden = new Uint8Array(n);
  let q = ''; // '"', "'" or '$' (Bash $'...')
  let depth = 0; // open $( ... ) substitutions (both dialects) and PowerShell ( ... ) groups: their text is hidden
  let bt = false; // inside a Bash backtick pair: hidden
  for (let p = 0; p < n; p++) {
    const c = text[p];
    if (q === "'") { hidden[p] = 1; if (c === "'") q = ''; continue; }
    if (q !== '' && c === esc) { hidden[p] = 1; if (p + 1 < n) hidden[++p] = 1; continue; }
    if (q !== '') { hidden[p] = 1; if (c === (q === '"' ? '"' : "'")) q = ''; continue; }
    if (c === esc) { hidden[p] = 1; if (p + 1 < n) hidden[++p] = 1; }
    else if (c === '"' || c === "'") { q = c; hidden[p] = 1; }
    else if (c === '$' && text[p + 1] === "'" && !ps) { q = '$'; hidden[p] = hidden[++p] = 1; }
    else if (c === '$' && text[p + 1] === '(') { depth++; hidden[p] = hidden[++p] = 1; }
    else if (c === '(' && (ps || depth > 0)) { depth++; hidden[p] = 1; }
    else if (c === ')' && depth > 0) { depth--; hidden[p] = 1; }
    else if (c === '`' && !ps) { bt = !bt; hidden[p] = 1; }
    else if (ps && c === '<' && text[p + 1] === '#') {
      const j = text.indexOf('#>', p + 2);
      const e = j < 0 ? n : j + 2;
      hidden.fill(1, p, e);
      p = e - 1;
    } else if (depth > 0 || bt) hidden[p] = 1;
  }
  return hidden;
}
function buildArgIndex(text, ps) {
  const n = text.length;
  const esc = ps ? '`' : '\\';
  const hidden = new Uint8Array(n);
  const run = new Int32Array(n + 1); // run[p] = length of the run of esc chars ending at p - 1
  let q = '';
  for (let p = 0; p < n; p++) {
    const c = text[p];
    if (q) { hidden[p] = 1; if (c === q) q = ''; } else if (c === '"' || c === "'") { q = c; hidden[p] = 1; }
    run[p + 1] = c === esc ? run[p] + 1 : 0;
  }
  const plain = termTable(text, ps, hidden, run);
  const shellH = shellHidden(text, ps);
  const shell = termTable(text, ps, shellH, run);
  for (let p = 0; p <= n; p++) if (shell[p] > plain[p]) plain[p] = shell[p];
  return { nextTerm: plain, hiddenPlain: hidden, hiddenShell: shellH };
}
// nearest `#>` start at or after each position, or -1 (one right-to-left pass).
function nextCloseTable(text) {
  const n = text.length;
  const t = new Int32Array(n + 2).fill(-1);
  for (let p = n - 2; p >= 0; p--) t[p] = text[p] === '#' && text[p + 1] === '>' ? p : t[p + 1];
  return t;
}
// nearest token start at or after each position, or -1 (one right-to-left pass).
function nextTokenTable(text, token) {
  const n = text.length;
  const t = new Int32Array(n + 1).fill(-1);
  for (let p = n - 1; p >= 0; p--) {
    token.lastIndex = p;
    t[p] = token.test(text) ? p : t[p + 1];
  }
  return t;
}
// Like nextWord, but also steps over a line continuation of the dialect at a word start and over redirection operators (`<`, `>`, the `&`
// of `>&` / `<&` / `&>`); returns null at the end of the text or at any other separator. It does not stop at line ends: the readers
// compare the word start with ctx.argEnd.
function argWord(text, i, ps, cm) {
  const n = text.length;
  for (;;) {
    while (i < n && /\s/.test(text[i])) i++;
    if (i >= n) return null;
    const c = text[i];
    if (cm && ps && c === '<' && text[i + 1] === '#') { const j = cm.cmtClose(i + 2); if (j < 0) return null; i = j + 2; } // read mode: a block comment is whitespace
    else if (!ps && c === '\\' && text[i + 1] === '\n') i += 2;
    else if (ps && c === '`' && text[i + 1] === '\n') i += 2;
    else if (ps && c === '`' && text[i + 1] === '\r' && text[i + 2] === '\n') i += 3;
    else if (c === '<' || c === '>') { i++; if (text[i] === '&') i++; }
    else if (c === '&' && text[i + 1] === '>') i++;
    else break;
  }
  return nextWord(text, i);
}
// PowerShell: does the next word (before position stop) start with a backtick that ends the line? BASE read that backtick as a word, so the
// readers that ask "is there another word" still count it (no ask is lost).
function psContinuationAt(text, i, stop) {
  while (i < text.length && /\s/.test(text[i])) i++;
  return i < stop && text[i] === '`' && (text[i + 1] === '\n' || (text[i + 1] === '\r' && text[i + 2] === '\n'));
}
// The inner text of a whole word that is one "..." or '...' span, else null.
function quotedContent(w) {
  const l = w.length;
  if (l < 2 || (w[0] !== '"' && w[0] !== "'") || w[l - 1] !== w[0] || w.indexOf(w[0], 1) !== l - 1) return null;
  return w.slice(1, -1);
}
function cleanForces(text, i, ctx, read) {
  const end = ctx.argEnd(i);
  const cm = read ? ctx : null;
  const rw = (w) => (read ? readWord(w, ctx.ps) ?? w : w);
  for (let k = 0; k < MAX_GIT_OPTIONS; k++) {
    const r = argWord(text, i, ctx.ps, cm);
    if (!r || r[0] >= end) return false;
    const w = rw(text.slice(r[0], r[1]));
    i = r[1];
    if (w === '--') return false;
    if (w.startsWith('--force')) return true;
    const q = quotedContent(w);
    if (q !== null) { const ql = shortLetters(q); if (q.startsWith('--force') || (ql !== null && /[fF]/.test(ql))) return true; }
    // git reads options after paths too: a force token later in clean's own arguments asks (fail closed; a newline or `;` may sit in a quote).
    if (w[0] !== '-') return ctx.tokenIn(CLEAN_FORCE_TOKEN, r[0]) || (read && ctx.wordIn(FORCE_GROUP_WORD, r[0]));
    const l = shortLetters(w);
    if (l !== null && /[fF]/.test(l)) return true;
    if (w === '-e' || w === '--exclude') { const v = argWord(text, i, ctx.ps, cm); if (!v || v[0] >= end) return false; i = v[1]; }
  }
  return true;
}
const quotedForceWord = (w) => w === '"-f"' || w === "'-f'" || w === '"--force"' || w === "'--force'";
function checkoutDiscards(text, i, ctx, read) {
  const cm = read ? ctx : null;
  const rw = (w) => (read ? readWord(w, ctx.ps) ?? w : w);
  let commits = 0;
  let branchValue = false;
  let words = 0; // non-option words read so far (a -b value counts)
  for (let k = 0; k < MAX_GIT_OPTIONS; k++) {
    const prev = i;
    const r = argWord(text, i, ctx.ps, cm);
    if (!r) return false;
    const w = rw(text.slice(r[0], r[1]));
    i = r[1];
    if (w === '--') return argWord(text, i, ctx.ps, cm) !== null || (ctx.ps && psContinuationAt(text, i, text.length));
    if (quotedForceWord(w)) return true;
    if (w[0] === '-') {
      if (forceWord(w, 'b') || w === '--pathspec-from-file' || w.startsWith('--pathspec-from-file=')) return true;
      // -b / -B / --orphan take the new branch name as the next word (not a commit or path).
      const l = shortLetters(w);
      if (w === '--orphan' || (l !== null && /[bB]$/.test(l))) branchValue = true;
    } else if (words > 0 && (text[r[0]] === '#' || /[\n\r]/.test(text.slice(prev, r[0])))) return false; // a later line: another command
    else if (branchValue) { branchValue = false; words++; }
    else if (text[i] === '<' || text[i] === '>') continue; // a redirection fd (`2>&1`), not an argument
    else if (words++, ++commits > 1) {
      // git reads options after paths too: a later force token in checkout's own arguments asks (fail closed).
      return ctx.tokenIn(CHECKOUT_FORCE_TOKEN, r[0]) || (read && ctx.wordIn(FORCE_GROUP_WORD, r[0]));
    }
  }
  return true;
}
// -f, a long option of 3+ characters that --force starts with, or a short group with f before the value-taking letter.
const longAbbrev = (w, full) => w.length >= 3 && w[1] === '-' && full.startsWith(w);
function forceWord(w, valueLetter) {
  if (longAbbrev(w, '--force')) return true;
  const l = shortLetters(w);
  if (l === null) return false;
  const v = l.search(valueLetter === 'b' ? /[bB]/ : /[cC]/);
  return /[fF]/.test(v < 0 ? l : l.slice(0, v));
}
function restoreDiscards(text, i, ctx, read) {
  const ps = ctx.ps;
  const cm = read ? ctx : null;
  const rw = (w) => (read ? readWord(w, ps) ?? w : w);
  const end = ctx.argEnd(i);
  let staged = false;
  let worktree = false;
  let paths = false;
  // Options may follow path words, so read on past them. Every word counts toward the cap (a rescan per `restore` keyword in
  // hostile input must stay bounded); needing more words fails closed. After a path word a flag may only add an ask (worktree),
  // never remove one (staged), so words that are not restore's own cannot turn an ask into no decision.
  for (let k = 0; k < MAX_GIT_OPTIONS; k++) {
    // PowerShell: a backtick that ends a line is a continuation, but a restore with nothing else after it is still read as a path (BASE read the backtick as a word).
    if (ps && !paths && psContinuationAt(text, i, end)) paths = true;
    const r = argWord(text, i, ps, cm);
    if (!r || r[0] >= end) return paths && (!staged || worktree);
    const w = rw(text.slice(r[0], r[1]));
    i = r[1];
    if (w === '--') { const x = argWord(text, i, ps, cm); return (paths || (x !== null && x[0] < end)) && (!staged || worktree); }
    if (w[0] !== '-') {
      // a fully quoted --worktree / -W still sets worktree; the word otherwise stays a path
      const q = quotedContent(w);
      if (q !== null && q[0] === '-') { const ql = shortLetters(q); if (longAbbrev(q, '--worktree') || (ql !== null && ql.split('s')[0].includes('W'))) worktree = true; }
      paths = true;
      continue;
    }
    if (w === '--staged') { if (!paths) staged = true; }
    else if (longAbbrev(w, '--worktree')) worktree = true;
    else if (w === '--pathspec-from-file' || w.startsWith('--pathspec-from-file=')) paths = true;
    else if (w === '-s' || w === '--source') { const v = argWord(text, i, ps, cm); if (!v || v[0] >= end) return paths && (!staged || worktree); i = v[1]; }
    else {
      // Short group: stop at `s`, the rest is its attached value (-sStaging).
      const l = shortLetters(w);
      if (l !== null) {
        const g = l.split('s')[0];
        if (g.includes('S') && !paths) staged = true;
        if (g.includes('W')) worktree = true;
      }
    }
  }
  return true;
}
function switchDiscards(text, i, ctx, read) {
  const end = ctx.argEnd(i);
  const cm = read ? ctx : null;
  const rw = (w) => (read ? readWord(w, ctx.ps) ?? w : w);
  let words = 0;
  for (let k = 0; k < MAX_GIT_OPTIONS; k++) {
    const r = argWord(text, i, ctx.ps, cm);
    if (!r || r[0] >= end) return false;
    const w = rw(text.slice(r[0], r[1]));
    i = r[1];
    if (w === '--') return false;
    const q = quotedContent(w);
    if (q !== null && (longAbbrev(q, '--discard-changes') || forceWord(q, 'c'))) return true;
    if (w[0] !== '-') {
      if ((text[i] === '<' || text[i] === '>') && /^(\d+|\*)$/.test(w)) continue; // a redirection fd (`2>x`), not an argument
      if (++words > 2) return false;
      continue;
    }
    if (longAbbrev(w, '--discard-changes') || forceWord(w, 'c')) return true;
  }
  return true;
}
// Read-mode readers for the rules that match a keyword and one argument: the first argument word (read) within the argument end.
function firstReadWord(text, end, ctx) {
  const r = argWord(text, end, ctx.ps, ctx);
  if (!r || r[0] >= ctx.argEnd(end)) return null;
  return [readWord(text.slice(r[0], r[1]), ctx.ps) ?? text.slice(r[0], r[1]), r[1]];
}
function branchForceRead(text, end, ctx) { const w = firstReadWord(text, end, ctx); return w !== null && w[0] === '-D'; }
function stashDropRead(text, end, ctx) { const w = firstReadWord(text, end, ctx); return w !== null && /^(?:drop|clear)$/i.test(w[0]); }
function dotDiscardRead(text, end, ctx) {
  const w = firstReadWord(text, end, ctx);
  if (w === null) return false;
  if (w[0] === '.') return true;
  if (w[0] !== '--') return false;
  const x = firstReadWord(text, w[1], ctx);
  return x !== null && x[0] === '.';
}
const isSpace = (c) => c === ' ' || c === '\t' || c === '\n' || c === '\r' || c === '\v' || c === '\f';
// End index of the word starting at i, or -1 if it cannot be parsed (unterminated quote, $( without ")" ).
// Bash: backslash escapes any next character, a backtick pair is a substitution. PowerShell: backtick escapes, backslash is plain.
// strict (read words): only the dialect's own escape char escapes inside "...", and a backslash or backtick before the closing quote never
// closes it early (a PowerShell string like "a`" ; " is one word).
function gitWordEnd(s, i, ps, limit, strict) {
  const n = limit === undefined ? s.length : limit;
  while (i < n) {
    const c = s[i];
    if (isSpace(c)) return i;
    if (c === '"') {
      i++;
      for (;;) {
        if (i >= n) return -1;
        const d = s[i];
        if (d === '"') { i++; break; }
        if (strict ? d === (ps ? '`' : '\\') : (d === '\\' || d === '`')) {
          // A backslash right before the closing quote at the end of a word ("C:\repo\") closes it (PowerShell reading, revealing more words).
          if (!strict && s[i + 1] === '"' && (i + 2 >= n || isSpace(s[i + 2]))) { i += 2; break; }
          if (i + 1 >= n) return -1;
          i += 2; continue;
        }
        i++;
      }
    } else if (c === '$' && s[i + 1] === "'" && !ps) {
      // Bash ANSI-C quoting: a backslash skips the next character, a quote closes the span.
      i += 2;
      for (;;) {
        if (i >= n) return -1;
        const d = s[i];
        if (d === "'") { i++; break; }
        i += d === '\\' ? 2 : 1;
      }
    } else if (c === "'") {
      const e = s.indexOf("'", i + 1);
      if (e < 0 || e >= n) return -1;
      i = e + 1;
    } else if ((c === '$' && s[i + 1] === '(') || (c === '(' && ps)) {
      // $( ... ) in both dialects, ( ... ) grouping in PowerShell: opaque up to the matching ")", nesting counted in this one pass; quoted text is skipped.
      if (c === '$') i++;
      let depth = 0;
      for (;;) {
        if (i >= n) return -1;
        const d = s[i];
        if (d === '"' || d === "'") {
          const e = s.indexOf(d, i + 1);
          if (e < 0 || e >= n) return -1;
          i = e + 1; continue;
        }
        i++;
        if (d === '(') depth++;
        else if (d === ')' && --depth === 0) break;
      }
    } else if (c === '`' && !ps) {
      const e = s.indexOf('`', i + 1);
      i = e < 0 ? i + 1 : e + 1; // unpaired backtick: plain character
    } else if ((c === '`' && ps) || (c === '\\' && !ps)) {
      i += i + 1 < n ? 2 : 1;
    } else {
      i++;
      while (i < n) {
        const d = s[i];
        if (isSpace(d) || d === '"' || d === "'" || d === '\\' || d === '`' || (d === '$' && s[i + 1] === "'" && !ps) || (d === '(' && ps) || (d === '$' && s[i + 1] === '(')) break;
        i++;
      }
    }
  }
  return n;
}

// ---- read words ---------------------------------------------------------------------------------------------------------
// The read value of a word: its quotes and escapes removed, as the shell passes it to git (`-"f"`, `$'-f'`, `-\f` all read `-f`), or null
// if that cannot be told (unterminated quote, `$(`, a Bash backtick pair, a PowerShell `(`). Bash: backslash stands for the next char
// (before a line feed it vanishes); inside "..." it is removed only before " \ $ ` and LF; '...' is literal; $'...' decodes \\ \' \" only.
// PowerShell: a backtick stands for the next char (before a line feed or CR LF it vanishes) outside single quotes; '' and "" inside the
// same quotes stand for one quote.
function readWord(w, ps) {
  const n = w.length;
  const esc = ps ? '`' : '\\';
  let out = '';
  let i = 0;
  while (i < n) {
    const c = w[i];
    if (c === '"') {
      i++;
      for (;;) {
        if (i >= n) return null;
        const d = w[i];
        if (d === '"') {
          if (ps && w[i + 1] === '"') { out += '"'; i += 2; continue; }
          i++;
          break;
        }
        if (d === esc) {
          const e = w[i + 1];
          if (e === undefined) return null;
          if (e === '\n') i += 2;
          else if (ps && e === '\r' && w[i + 2] === '\n') i += 3;
          else if (ps || e === '"' || e === '\\' || e === '$' || e === '`') { out += e; i += 2; }
          else { out += d; i++; }
          continue;
        }
        if ((d === '$' && w[i + 1] === '(') || (!ps && d === '`')) return null;
        out += d;
        i++;
      }
    } else if (c === "'") {
      i++;
      for (;;) {
        if (i >= n) return null;
        if (w[i] === "'") {
          if (ps && w[i + 1] === "'") { out += "'"; i += 2; continue; }
          i++;
          break;
        }
        out += w[i++];
      }
    } else if (c === '$' && w[i + 1] === "'" && !ps) {
      i += 2;
      for (;;) {
        if (i >= n) return null;
        const d = w[i];
        if (d === "'") { i++; break; }
        const e = w[i + 1];
        if (d === '\\' && (e === '\\' || e === "'" || e === '"')) { out += e; i += 2; } else { out += d; i++; }
      }
    } else if ((c === '$' && w[i + 1] === '(') || (c === '(' && ps) || (c === '`' && !ps)) {
      return null;
    } else if (c === esc) {
      const e = w[i + 1];
      if (e === undefined) { out += c; i++; } else if (e === '\n') i += 2;
      else if (ps && e === '\r' && w[i + 2] === '\n') i += 3;
      else { out += e; i += 2; }
    } else if (c === ';' || c === '|' || c === '&' || c === '<' || c === '>' || c === ')') {
      return out; // an unquoted separator ends the word (`-f;`)
    } else { out += c; i++; }
  }
  return out;
}
const MAX_READ_FAILS = 16; // unparseable words that may scan to the end of the text; later words are split at whitespace
// Per text, in one left-to-right pass: every word (block comments skipped on PowerShell) with its start, end and read value. nextIdx[p] =
// the index of the first word starting at or after p. A word gitWordEnd cannot parse runs to the next whitespace and keeps its raw text.
function buildReadWords(text, ps) {
  const n = text.length;
  const starts = [];
  const ends = [];
  const values = [];
  const ok = [];
  let fails = 0;
  let i = 0;
  while (i < n) {
    if (isSpace(text[i])) { i++; continue; }
    if (ps && text[i] === '<' && text[i + 1] === '#') {
      const j = text.indexOf('#>', i + 2);
      i = j < 0 ? n : j + 2;
      continue;
    }
    let e = fails < MAX_READ_FAILS ? gitWordEnd(text, i, ps, undefined, true) : -1;
    if (e < 0) {
      fails++;
      e = i + 1;
      while (e < n && !isSpace(text[e])) e++;
    }
    const raw = text.slice(i, e);
    const v = readWord(raw, ps);
    starts.push(i);
    ends.push(e);
    values.push(v ?? raw);
    ok.push(v !== null);
    i = e;
  }
  const nextIdx = new Int32Array(n + 1);
  nextIdx[n] = starts.length;
  for (let p = n - 1, k = starts.length - 1; p >= 0; p--) {
    if (k >= 0 && starts[k] === p) k--;
    nextIdx[p] = k + 1;
  }
  return { starts, ends, values, ok, nextIdx, hits: new Map() };
}
// Read-word predicates (tested on the read value).
const RESET_HARD_WORD = (v) => v.toLowerCase() === '--hard';
const RESET_MERGE_WORD = (v) => /^--(?:merge|keep)$/i.test(v);
const PUSH_FORCE_WORD = (v) => /^(?:--force|-[a-z]*f[a-z]*|\+.+)$/i.test(v);
const PUSH_MAIN_WORD = (v) => /\b(?:main|master)\b/i.test(v);
const FORCE_GROUP_WORD = (v) => /^(?:--force|-[a-eg-zA-EG-Z]*[fF])/.test(v);

// Joined view: the text with line continuations removed (Bash backslash + LF; PowerShell backtick + LF or CR LF). A continuation
// char counts only if it ends a run of that char of odd length. One left-to-right pass. Used only after the original text gave no reason.
function joinContinuations(text, ps) {
  const esc = ps ? '`' : '\\';
  const parts = [];
  let last = 0;
  let run = 0;
  for (let i = 0; i < text.length; i++) {
    if (text[i] !== esc) { run = 0; continue; }
    run++;
    if (run % 2 === 0) continue;
    const nl = text[i + 1] === '\n' ? 1 : (ps && text[i + 1] === '\r' && text[i + 2] === '\n') ? 2 : 0;
    if (!nl) continue;
    parts.push(text.slice(last, i));
    i += nl;
    last = i + 1;
    run = 0;
  }
  if (last === 0) return text;
  parts.push(text.slice(last));
  return parts.join('');
}

// Quote-idiom view: `'"'"'` (a single quote written inside a single-quoted bash -c string) read as the `'` the inner shell sees.
function quoteIdiomView(text) {
  return text.includes(`'"'"'`) ? text.split(`'"'"'`).join("'") : text;
}

// Returns the reason to ask about, or null. The original text is scanned first; the joined view, then the quote-idiom view, only if the earlier ones give no reason.
function gitAskChain(text, ps) {
  const why = gitScan(text, ps);
  if (why) return why;
  const joined = joinContinuations(text, ps);
  const why2 = joined === text ? null : gitScan(joined, ps);
  if (why2) return why2;
  const idiom = quoteIdiomView(joined);
  return idiom === joined ? null : gitScan(idiom, ps);
}
// PowerShell space view: same length, every char PowerShell's tokenizer reads as a word break (NBSP, U+0085, Unicode separators;
// not U+FEFF) becomes a space. Scanned as an extra view, so a Unicode space inside an option value never hides the real subcommand.
const PS_BREAKS = /[\u00A0\u0085\u1680\u2000-\u200A\u2028\u2029\u202F\u205F\u3000]/g;
function gitAsk(text, ps) {
  const why = gitAskChain(text, ps);
  if (why) return why;
  const view = text.replace(PS_BREAKS, ' ');
  return view === text ? null : gitAskChain(view, ps);
}

const FORCE_TOKEN = /\s(?:(?:--force|-[a-z]*f[a-z]*)(?:\s|$|\)|")|\+[^\s;&|()<>"']|(?:"--force"|"-[a-z]*f[a-z]*"|'--force'|'-[a-z]*f[a-z]*'|"\+[^\s"]+"|'\+[^\s']+')(?![^\s;&|()<>"']))/iy;
const MAIN_TOKEN = /\b(main|master)\b/iy;
// Whitelist for the shared argument end: nextBad[k] = the first char at or after k that is not plain; nextLf[k] = the first LF at or after k.
// Plain: ASCII letters, digits, space, tab, - _ . / : @ = , + ~ ^ * ? ! [ ], the quotes ' and ", and the separators ; | & < > #.
// Not plain: any other char (backslash, backtick, $ ( ) { } %, non-ASCII, VT, FF, CR other than before an LF), `>|`, `--%`, and a # that
// does not start the text or follow a space, tab or LF (PowerShell: or `<`, the block comment opener).
const PLAIN_CHAR = /[A-Za-z0-9 \t\n\-_.\/:@=,+~^*?![\]'";|&<>#]/;
function plainTable(text, ps) {
  const n = text.length;
  const nextBad = new Int32Array(n + 1).fill(n);
  const nextLf = new Int32Array(n + 1).fill(n);
  // PowerShell block comments (<# ... #>, or to the end if unclosed) may span lines: an LF inside one is not a line end. Their chars are still checked.
  const inCmt = new Uint8Array(n + 1);
  if (ps) {
    let open = false;
    for (let k = 0; k < n; k++) {
      if (!open && text[k] === '<' && text[k + 1] === '#') { open = true; inCmt[k] = inCmt[k + 1] = 1; k++; continue; }
      if (open && text[k] === '#' && text[k + 1] === '>') { inCmt[k] = inCmt[k + 1] = 1; open = false; k++; continue; }
      inCmt[k] = open ? 1 : 0;
    }
  }
  // An LF after an odd run of escape chars (backslash or backtick, either dialect; one CR may sit between) continues the line: not a line end.
  const cont = new Uint8Array(n + 1);
  for (let k = 0, run = 0; k < n; k++) {
    const c = text[k];
    if (c === '\n') { cont[k] = run % 2; run = 0; }
    else if (c === '\\' || c === '`') run++;
    else if (c !== '\r') run = 0;
  }
  for (let k = n - 1; k >= 0; k--) {
    const c = text[k];
    let bad = !PLAIN_CHAR.test(c);
    if (c === '\r') bad = text[k + 1] !== '\n';
    else if (c === '>' && text[k + 1] === '|') bad = true;
    else if (c === '-' && text[k + 1] === '-' && text[k + 2] === '%') bad = true;
    else if (c === '#' && k > 0 && text[k - 1] !== ' ' && text[k - 1] !== '\t' && text[k - 1] !== '\n' && !(ps && text[k - 1] === '<')) bad = true;
    nextBad[k] = bad ? k : nextBad[k + 1];
    nextLf[k] = c === '\n' && !inCmt[k] && !cont[k] ? k : nextLf[k + 1];
  }
  return { nextBad, nextLf };
}
function gitScan(text, ps) {
  const n = text.length;
  const start = /\bgit(\.exe)?\s+/gi;
  let budget = 4 * n + 100000; // total characters the scans may read; a pathological input runs out and asks
  let argIdx = null;
  let plain = null;
  let gitFrom = 0;
  let firstShifter = null;
  let cmtTable = null;
  let words = null;
  const tables = new Map();
  const ctx = {
    ps,
    // End of a git subcommand's own arguments, seen from position p (shared by push, checkout, clean, restore, switch, reset). A whitelist:
    // the shared end is used only when every char from the text start to the line end of position p (the argument position, which can be on a later
    // line than the git word when a git option value is a quoted string holding an LF) is plain (plainTable); otherwise the arguments read to the
    // line end (LF) or the quote-aware end, whichever is later.
    argEnd: (p) => {
      if (!plain) {
        budget -= n;
        plain = plainTable(text, ps);
      }
      const idx = (argIdx ??= buildArgIndex(text, ps));
      // Shared end only when the git word is outside every quote in both readings and the line is plain; else the later of the two ends.
      // Also: every char from the text start to the git line's LF is plain (no escapes, substitutions or typographic quotes), and nothing before
      // the git word can hide a quote char from the readings (a comment, a heredoc or a here-string). Then the readings can be trusted.
      firstShifter ??= text.search(/#|<<|@['"]/);
      if (
        plain.nextBad[0] >= plain.nextLf[p] &&
        (firstShifter < 0 || firstShifter >= p) &&
        !idx.hiddenPlain[gitFrom] &&
        !idx.hiddenShell[gitFrom]
      )
        return idx.nextTerm[p];
      return Math.max(idx.nextTerm[p], plain.nextLf[p]);
    },
    pushEnd: (p) => ctx.argEnd(p),
    // Is there a token (from nextTokenTable) from position p up to position stop?
    tokenBetween: (token, p, stop) => {
      let t = tables.get(token);
      if (!t) tables.set(token, (t = nextTokenTable(text, token)));
      return p >= 0 && t[p] !== -1 && t[p] < stop;
    },
    tokenIn: (token, p) => ctx.tokenBetween(token, p, ctx.argEnd(p)),
    // Read words (quotes and escapes removed) of the whole text, built once.
    readWords: () => (words ??= (budget -= n, buildReadWords(text, ps))),
    // Is there a word starting in [p, stop) whose read value satisfies pred?
    wordBetween: (pred, p, stop) => {
      const w = ctx.readWords();
      let hit = w.hits.get(pred);
      if (!hit) {
        const cnt = w.values.length;
        hit = new Int32Array(cnt + 1).fill(-1);
        for (let k = cnt - 1; k >= 0; k--) hit[k] = pred(w.values[k]) ? k : hit[k + 1];
        w.hits.set(pred, hit);
      }
      const h = hit[w.nextIdx[p]];
      return h >= 0 && w.starts[h] < stop;
    },
    // Index of the word starting exactly at p, or -1.
    wordAt: (p) => {
      const w = ctx.readWords();
      const k = w.nextIdx[p];
      return k < w.starts.length && w.starts[k] === p ? k : -1;
    },
    wordIn: (pred, p) => ctx.wordBetween(pred, p, ctx.argEnd(p)),
    // Start of the nearest `#>` at or after p, or -1 (PowerShell block comment end).
    cmtClose: (p) => (cmtTable ??= (budget -= n, nextCloseTable(text)))[p],
  };
  const rules = [
    [/push\b/iy, 'Force push rewrites remote history (use --force-with-lease if you must)', false, (p) => ctx.tokenBetween(FORCE_TOKEN, p + 4, ctx.pushEnd(p + 4)),
      ['push'], (end) => ctx.tokenBetween(FORCE_TOKEN, end - 1, ctx.pushEnd(end)) || ctx.wordBetween(PUSH_FORCE_WORD, end, ctx.pushEnd(end))],
    [/push\b/iy, 'Pushing directly to main/master', false, (p) => ctx.tokenBetween(MAIN_TOKEN, p + 4, ctx.pushEnd(p + 4)),
      ['push'], (end) => ctx.tokenBetween(MAIN_TOKEN, end, ctx.pushEnd(end)) || ctx.wordBetween(PUSH_MAIN_WORD, end, ctx.pushEnd(end))],
    ...gitRules.map(([re, why, lowerOnly, args, names, readArgs]) => [re, why, lowerOnly, args ? (() => args(text, re.lastIndex, ctx)) : null, names, readArgs ? ((end) => readArgs(text, end, ctx)) : null]),
  ];
  // Quoted git mention (clean text only): a match that is a whole quoted word without `$` is read only up to its closing quote.
  let clean = null;
  let cur = 0;
  let quote = null;
  let open = -1;
  let span = null; // { open, close, ok } for the span of `open`
  let badPos = -1; // start of the word the last walk could not parse
  const mentionLimit = (idx) => {
    if (clean === null) clean = isCleanText(text, ps);
    if (!clean) return -1;
    for (; cur < idx; cur++) {
      const c = text[cur];
      if (c === '"' || c === "'") { if (quote === null) { quote = c; open = cur; } else if (quote === c) quote = null; }
    }
    if (quote === null) return -1;
    if (!span || span.open !== open) {
      const close = text.indexOf(quote, idx);
      const sep = (c) => c === undefined || isSpace(c) || c === ';' || c === '&' || c === '|';
      span = { open, close, ok: close > 0 && !text.slice(open, close).includes('$') && sep(text[open - 1]) && sep(text[close + 1]) };
    }
    return span.ok ? span.close : -1;
  };
  // 'sub' = a subcommand word ended the walk, 'limit' = ran into the limit, 'bad' = unparseable word (limited walks only), or a reason.
  const walk = (m, from, limit) => {
    const lower = m[0].startsWith('git');
    let pos = from;
    let options = 0;
    let afterOption = false;
    while (pos < limit) {
      // A PowerShell block comment among the words counts as whitespace (it is no option and does not change afterOption); unterminated: the walk ends.
      if (ps && text[pos] === '<' && text[pos + 1] === '#') {
        const close = ctx.cmtClose(pos + 2);
        if (close < 0) return 'limit';
        pos = close + 2;
        while (pos < limit && isSpace(text[pos])) pos++;
        continue;
      }
      for (const [re, why, lowerOnly, ahead] of rules) {
        if (lowerOnly && !lower) continue;
        re.lastIndex = pos;
        if (re.test(text) && (!ahead || ahead(pos))) return why;
      }
      // Read pass: the same rules on the read words (the subcommand and its arguments with quotes and escapes removed).
      const wi = ctx.wordAt(pos);
      if (wi >= 0 && words.ok[wi] && words.ends[wi] <= limit) {
        const val = words.values[wi];
        const lval = val.toLowerCase();
        const we = words.ends[wi];
        const rend = we < n && isSpace(text[we]) ? we + 1 : we;
        for (const [, why, lowerOnly, , names, readArgs] of rules) {
          if (!readArgs || (lowerOnly && !lower)) continue;
          if (names.includes(lowerOnly ? val : lval) && readArgs(rend)) return why;
        }
      }
      const c = text[pos];
      const dash = c === '-' || ((c === '"' || c === "'") && text[pos + 1] === '-') || (!ps && c === '$' && text[pos + 1] === "'" && text[pos + 2] === '-');
      if (!dash && !afterOption) return 'sub'; // this word is the subcommand
      if (dash && ++options > MAX_GIT_OPTIONS) return GIT_TOO_COMPLEX;
      const end = gitWordEnd(text, pos, ps, limit);
      if (end < 0) { badPos = pos; return limit < n ? 'bad' : GIT_TOO_COMPLEX; }
      // end > limit cannot happen on clean text (a backslash/backtick skip is the only way past the limit, and it makes the text unclean); kept as a guard
      if (end > limit) return 'limit';
      budget -= end - pos;
      if (budget < 0) return GIT_TOO_COMPLEX;
      afterOption = dash;
      pos = end;
      while (pos < limit && isSpace(text[pos])) pos++;
    }
    return 'limit';
  };
  // Fallback when a word cannot be parsed: read the rest as whitespace-separated words and test the rules at each word start (rule hits
  // only). The result at a position does not depend on the mention, so each region is read once per case.
  const scannedTo = [0, 0];
  const wordScan = (lower, p) => {
    let pos = Math.max(p, scannedTo[lower ? 1 : 0]);
    while (pos < n) {
      while (pos < n && isSpace(text[pos])) pos++;
      if (pos >= n) break;
      for (const [re, why, lowerOnly, ahead] of rules) {
        if (lowerOnly && !lower) continue;
        re.lastIndex = pos;
        if (re.test(text) && (!ahead || ahead(pos))) return why;
      }
      let e = pos;
      while (e < n && !isSpace(text[e])) e++;
      budget -= e - pos;
      if (budget < 0) return GIT_TOO_COMPLEX;
      pos = e;
    }
    scannedTo[lower ? 1 : 0] = n;
    return null;
  };
  for (let m; (m = start.exec(text)); ) {
    const from = m.index + m[0].length;
    gitFrom = m.index;
    const lim = mentionLimit(m.index);
    badPos = -1;
    let r = walk(m, from, lim < 0 ? n : lim);
    if (r === 'limit' && lim >= 0) r = walk(m, from, n); // no subcommand before the closing quote: judge as today
    // An unparseable word inside a quoted mention is no reason to ask by itself, but the rest may still be run by another shell (cmd /c).
    if (r === 'bad') r = wordScan(m[0].startsWith('git'), badPos) || 'bad';
    if (r !== 'sub' && r !== 'limit' && r !== 'bad') return r;
  }
  return null;
}

// `dd ... of=/dev/` on one line (a trailing-backslash continuation joins lines), in one left-to-right pass (the regex \bdd\s+.*of=/dev/ was quadratic on long input).
// Arms at a dd word (no [A-Za-z0-9_] before, whitespace after), skips the whole whitespace run (newlines included, as \s+ did),
// disarms at a line terminator (where `.` stops) and fires at of=/dev/ while armed.
function ddWritesDevice(text) {
  const n = text.length;
  let armed = false;
  for (let i = 0; i < n; i++) {
    const c = text[i];
    // A backslash right before a line break (LF or CRLF) continues the line: the dd stays armed.
    if (c === '\\' && (text[i + 1] === '\n' || (text[i + 1] === '\r' && text[i + 2] === '\n'))) { i += text[i + 1] === '\r' ? 2 : 1; continue; }
    if (c === '\n' || c === '\r' || c === '\u2028' || c === '\u2029') { armed = false; continue; }
    if ((c === 'd' || c === 'D') && (text[i + 1] === 'd' || text[i + 1] === 'D') && i + 2 < n && /\s/.test(text[i + 2]) &&
      (i === 0 || !/[A-Za-z0-9_]/.test(text[i - 1]))) {
      armed = true;
      i += 2;
      while (i + 1 < n && /\s/.test(text[i + 1])) i++;
    } else if (armed && (c === 'o' || c === 'O') && text.substr(i, 8).toLowerCase() === 'of=/dev/') return true;
  }
  return false;
}

const deny = [
  [R(String.raw`(^|[;&|]\s*)format(\.com)?\s+[A-Za-z]:|\b(Format-Volume|Clear-Disk|Initialize-Disk)\b|(^|[;&|]\s*)diskpart\b`), 'Disk formatting / partitioning'],
  [R(String.raw`\bmkfs(\.\w+)?\b`), 'Overwriting a disk device'],
  [{ test: (t) => ddWritesDevice(t) }, 'Overwriting a disk device'],
  [R(String.raw`:\(\)\s*\{\s*:\|:&\s*\};:`), 'Fork bomb'],
];

// ---- recursive delete scan ------------------------------------------------------------------------------------------
// `deleteDeny(text, ps)` returns a deny reason or null. It reads the text once, left to right, as a stream of words and does not
// care where commands start: quotes, commas, `=`, parentheses, braces, redirects, separators and backticks are only word breaks,
// so words inside quotes, subshells and substitutions are seen. A delete word (rm, rd, rmdir, Remove-Item, ri, del, erase, find) opens a "run" for its
// kind; every later word marks the run recursive, force or target; a complete run denies. Pipeline carry: an rm/ri delete word takes a target named earlier in the same | pipeline (in unclean text: anywhere earlier); a find run with a target hands it to an rm inside it (-exec rm). A Bash loop (a piped while, or a for whose list holds a target) hands its target to every rm in its body. A cmd del / erase run with /s completes on a drive root. A pipeline stage is the delete stage only when its command word (after prefixes such as sudo, env or xargs and its options) is a delete command; any other middle stage only transforms paths. A . that a filter narrows (a filtered bare find run, or a find / grep -l / Get-ChildItem -Include stage) is not handed on. Only tiny regexes on bounded strings run in the loop.
const DELETE_KINDS = {
  rm: 'Recursive force delete of a root, home or wildcard path',
  rd: 'Recursive delete of a drive root',
  rdx: 'Recursive delete of a drive root',
  ri: 'Recursive force Remove-Item of a root, home or wildcard path',
  find: 'find -delete of a root, home or wildcard path',
  cdel: 'Recursive delete of a drive root',
};
// Exact lowercase target spellings. Wildcard-only words (`*`, `.*`, `*.*`, `**`) are targets too (isWildcardOnly), and so are children globs.
const TARGETS = new Set(['/', '/*', '~', '~/', '$home', '*', '.', '..', '$env:userprofile', '$env:homedrive', '$env:home', '$env:systemdrive', '/c', '/c/']);
// Spellings that stay a target with trailing separators (`$HOME\`, `~\`, `$env:USERPROFILE/`, `$env:SystemDrive\`) and are children-glob bases.
const HOME_WORDS = new Set(['~', '$home', '$env:userprofile', '$env:homedrive', '$env:home', '$env:systemdrive']);

function isBreakChar(c) {
  const k = c.charCodeAt(0);
  if (k <= 32) return k === 32 || (k >= 9 && k <= 13);
  if (k === 0xa0 || k === 0x2028 || k === 0x2029 || k === 0xfeff || k === 0x1680 || k === 0x202f || k === 0x205f || k === 0x3000) return true;
  if (k >= 0x2000 && k <= 0x200a) return true;
  if (k >= 0x2018 && k <= 0x201e) return true;
  return c === '"' || c === "'" || c === ',' || c === '=' || c === ';' || c === '&' || c === '|' || c === '(' || c === ')' ||
    c === '{' || c === '}' || c === '<' || c === '>' || c === '`';
}

const DELETE_NAMES = [['remove-item', 'ri'], ['rmdir', 'rd'], ['rd', 'rd'], ['rm', 'rm'], ['ri', 'ri'], ['del', 'del'], ['erase', 'del'], ['find', 'find']];
function deleteKind(w) {
  // A delete name that ends the word: the whole word, or after a character outside [a-z0-9_] (the regex \b boundary). Only the
  // last 16 characters are read, so a huge word costs O(1). A word that starts with "-" (docker --rm) is never a delete word.
  if (w[0] === '-') return null;
  let b = (w.length > 20 ? w.slice(-20) : w).toLowerCase(); // longer than any name plus ".exe", so a cut tail never starts a name
  if (b.endsWith('.exe')) b = b.slice(0, -4);
  for (const [name, kind] of DELETE_NAMES) {
    if (!b.endsWith(name)) continue;
    const before = b.length - name.length - 1;
    if (before < 0 || !/[a-z0-9_]/.test(b[before])) return kind;
  }
  return null;
}

// A path part with no literal character: only * ? . and bracket classes ([, one or more characters, the next ]), with at least one
// * ? or class. One left-to-right pass (linear); a [ with no closing ] later is a literal.
function isWildcardOnly(p) {
  let star = false;
  for (let i = 0; i < p.length; i++) {
    const c = p[i];
    if (c === '*' || c === '?') star = true;
    else if (c === '[') {
      const close = p.indexOf(']', i + 2);
      if (close < 0) return false; // no closing bracket is left for any later [ either
      i = close;
      star = true;
    } else if (c !== '.') return false;
  }
  return star;
}

// A children glob: base, one or more separators, a wildcard-only last part. Returns the base (separators stripped, maybe '') or null.
function childrenBase(w) {
  const s = Math.max(w.lastIndexOf('/'), w.lastIndexOf('\\'));
  if (s < 0 || !isWildcardOnly(w.slice(s + 1))) return null;
  let e = s;
  while (e > 0 && (w[e - 1] === '\\' || w[e - 1] === '/')) e--;
  return w.slice(0, e);
}

function isTarget(w, noSlash) {
  const base = childrenBase(w);
  if (base !== null) {
    if (base === '') return w[0] === '/' && !noSlash; // the root; a lone PowerShell \ is the current drive's root: not a base
    if (base === '.') return true;
    if (base.length <= 24 && (HOME_WORDS.has(base.toLowerCase()) || isDriveRoot(base))) return true;
  } else if (w !== '?' && w.indexOf('/') < 0 && w.indexOf('\\') < 0 && isWildcardOnly(w)) return true; // children of the current folder; a lone ? is PowerShell's Where-Object alias
  // The 24-character cap applies to the word without its trailing separators, so `$HOME` plus many `\` stays a target.
  let e = w.length;
  while (e > 1 && (w[e - 1] === '\\' || w[e - 1] === '/')) e--;
  if (e > 24) return false;
  if (e < w.length && HOME_WORDS.has(w.slice(0, e).toLowerCase())) return true;
  if (w.length > 24) return false;
  const l = w.toLowerCase();
  if (TARGETS.has(l)) return !(noSlash && l[0] === '/');
  return isDriveRoot(w);
}

// A drive root: X:, X:\, X:/, X:\\, X:\., X:\*, X:\*.* (any letter case, either slash).
function isDriveRoot(w) {
  if (w.length > 7 || w.length < 2 || w[1] !== ':') return false;
  const l = w[0].toLowerCase();
  return l >= 'a' && l <= 'z' && /^([\\/][\\/]?([.*]|\*\.\*)?)?$/.test(w.slice(2));
}

// PowerShell reads an en dash, em dash or horizontal bar as a hyphen in a parameter.
const isPsDash = (c) => c === '-' || c === '\u2013' || c === '\u2014' || c === '\u2015';

// A name pattern that selects something: at least one character other than * ? . / \\ ^ $ (so `*`, `.*`, `./*` are not filters).
// Bracket classes are dropped first (`[a-z]*` matches everything), `+` is a repeat (`.+`), the empty pattern selects nothing.
// One left-to-right pass (linear): a `[` with a closing `]` later in the word drops the class, an unclosed `[` is a literal.
// regex (grep and find -regex patterns): `|` or a pattern whose every atom is followed by `*` or `?` can match the empty string, so it is no filter.
function isFilterPattern(w, regex = false) {
  const n = w.length;
  let closeAt = 0; // index of the next `]` at or after the last search, or -1 when none is left
  let atoms = 0;
  let lit = false;
  for (let i = 0; i < n; i++) {
    const c = w[i];
    if (c === '"' || c === "'") continue;
    if (c === '[' && closeAt >= 0) {
      if (closeAt <= i) closeAt = w.indexOf(']', i + 1);
      if (closeAt >= 0) {
        i = closeAt;
        if (regex && (w[i + 1] === '*' || w[i + 1] === '?')) i++; // a starred class can match nothing: no atom
        else atoms++;
        continue;
      }
    }
    if (regex && c === '|') return false;
    if (regex && c === '\\' && i + 1 < n) { if (w[i + 1] === '|') return false; i++; atoms++; lit = true; continue; }
    if ('*?.+/\\^$'.includes(c)) continue;
    lit = true;
    if (regex && (w[i + 1] === '*' || w[i + 1] === '?')) { i++; continue; }
    atoms++;
  }
  return lit && (!regex || atoms > 0);
}
const FIND_OUTPUT_OPTS = new Set(['-print', '-print0', '-printf', '-fprint', '-fprint0', '-fprintf', '-ls', '-fls', '-exec', '-execdir', '-ok', '-okdir']);
const FIND_PATTERN_OPTS = new Set(['-name', '-iname', '-path', '-ipath', '-wholename', '-iwholename', '-regex', '-iregex']);
// One word of a find expression (find run or find pipeline stage). State on st: expr (expression started), expect (next word is
// a pattern), filter, negated, dot (the search root is .), hard (any other target, or . after the expression started).
function markFindWord(st, w) {
  const l = w.toLowerCase();
  if (st.expect) { st.expect = false; if (w[0] !== '-' && !isTarget(w, false) && !st.negated && isFilterPattern(w, st.expectRe)) st.filter = true; } // an empty quoted pattern is no word: a following option is not a pattern
  if (w[0] === '-' || w === '!' || w === '\\!') st.expr = true;
  // An output action read before the filter prints every entry (find evaluates left to right): sticky, the stage reaches the folder.
  if (st.dot && !st.filter && FIND_OUTPUT_OPTS.has(l)) st.out = true;
  if (FIND_PATTERN_OPTS.has(l)) { st.expect = true; st.expectRe = l === '-regex' || l === '-iregex'; }
  else if (l === '-o' || l === '-or') st.filter = false;
  else if (w === '!' || w === '\\!' || l === '-not') { st.negated = true; st.filter = false; } // any negation: no exemption
  if (isTarget(w, false)) { if (w === '.' && !st.expr) st.dot = true; else st.hard = true; }
}
const findReaches = (run) => !!(run.hard || run.out || (run.dot && !(run.bare && run.filter)));

// Per-kind word classification: marks the run recursive / force / target.
function markWord(kind, run, w) {
  if (kind === 'rdx') return isDriveRoot(w); // crossed rd run: only a drive root completes it
  if (kind === 'cdel') {
    // cmd del / erase: /s plus a drive root (or a children glob of one). No pipeline or loop carry.
    if (w[0] === '/' && w.toLowerCase().split('/').includes('s')) run.rec = true;
    else if (isDriveRoot(w) || isDriveRoot(childrenBase(w) ?? '')) run.target = true;
    return run.rec && run.target;
  }
  if (kind === 'rm') {
    if (w.length >= 3 && w[0] === '-' && w[1] === '-') {
      const name = w.length <= 11 ? w.slice(2).toLowerCase() : '';
      if (name && 'recursive'.startsWith(name)) run.rec = true;
      if (name && 'force'.startsWith(name)) run.force = true;
    } else if (w.length >= 2 && w[0] === '-' && w[1] !== '-') {
      if (w.includes('r') || w.includes('R')) run.rec = true;
      if (w.includes('f') || w.includes('F')) run.force = true;
    } else if (isTarget(w, false)) run.target = true;
  } else if (kind === 'rd') {
    // cmd switches are /s /q ...; "/s/q" and "/q/s" are one word.
    if (w[0] === '/' && w.toLowerCase().split('/').includes('s')) run.rec = true;
    else if (isTarget(w, true)) run.target = true;
  } else if (kind === 'find') {
    markFindWord(run, w);
    // The filter is judged at the moment -delete is read (find evaluates left to right); a later -o cannot undo it.
    if (w.toLowerCase() === '-delete') { run.del = true; if (run.out || (run.dot && !(run.bare && run.filter))) run.wipe = true; }
    return run.del && (run.hard || run.wipe);
  } else if (w.length >= 2 && isPsDash(w[0]) && !isPsDash(w[1])) {
    const colon = w.indexOf(':');
    const name = (colon < 0 ? w : w.slice(0, colon)).slice(1);
    if (name && name.length <= 7) {
      const l = name.toLowerCase();
      if ('recurse'.startsWith(l)) run.rec = true;
      if ('force'.startsWith(l)) run.force = true;
    }
  } else if (isTarget(w, false)) run.target = true;
  return run.rec && run.target && (kind === 'rd' || run.force);
}

// Clean text: separators can be trusted, so a run may close at one. Anything this pass does not model (escapes, grouping,
// substitution, comments, heredocs, here-strings, typographic quotes, an unterminated quote) makes the text unclean, and an
// unclean text is scanned as a whole: no run ever closes (fails closed).
// relaxed (the delete scan only; callers that omit it keep the strict check): grouping and comment characters inside quotes are
// literal, an empty {} pair, a simple ${NAME} (outside quotes and inside double quotes) and a # comment that runs to the end of
// the text (no line break after it) do not make the text unclean. `$(`, `${` with other content and unquoted ( ) { } # stay unclean.
const SIMPLE_BRACE = /\$\{[A-Za-z_][A-Za-z0-9_]*\}/y;
const SIMPLE_BRACE_PS = /\$\{[A-Za-z_][A-Za-z0-9_:]*\}/y; // PowerShell ${env:NAME}; in bash ${x:0:1} is an expansion
function isCleanText(text, ps, relaxed = false) {
  let quote = null;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    const k = c.charCodeAt(0);
    if (k >= 0x2018 && k <= 0x201e) return false;
    if (c === '"' || c === "'") { if (quote === null) quote = c; else if (quote === c) quote = null; continue; }
    if (c === '\x60') return false;
    if (relaxed && c === '$' && text[i + 1] === '{' && quote !== "'") {
      const re = ps ? SIMPLE_BRACE_PS : SIMPLE_BRACE;
      re.lastIndex = i;
      const m = re.exec(text);
      if (!m) return false;
      i += m[0].length - 1;
      continue;
    }
    if (c === '(' || c === ')' || c === '{' || c === '}' || c === '#') {
      if (!relaxed) return false;
      if (quote !== null) {
        if (c === '(' && quote === '"' && text[i - 1] === '$') return false;
        continue;
      }
      if (c === '{' && text[i + 1] === '}') { i++; continue; }
      if (c === '#' && (i === 0 || ' \t\n'.includes(text[i - 1])) && !/[\n\r\u2028\u2029]/.test(text.slice(i))) return true;
      return false;
    }
    if (c === '\\' && !ps) return false;
    const next = text[i + 1];
    if (c === '<' && next === '<') return false;
    if ((c === '$' || c === '@') && (next === "'" || (c === '@' && next === '"'))) return false;
    if (c === '-' && next === '-' && text[i + 2] === '%') return false;
    if (c === '$' && next === '[') return false; // legacy arithmetic $[ ... ] hides separators
  }
  return quote === null;
}

// Words that keep command position for the next word. All of them run what follows at once and store nothing for later.
const PREFIX_WORDS = new Set(['sudo', 'env', 'command', 'git', 'time', 'nice', 'nohup', 'doas', 'exec']);
// git global options: with a separate value (-C <path>) or standalone / `=` form; they stay in the prefix after `git`.
const GIT_OPT_VALUE = new Set(['-c', '--git-dir', '--work-tree', '--namespace']);
const GIT_OPT_FLAG = /^(-p|--no-pager|--paginate|--no-replace-objects|--bare|--no-optional-locks|--(git-dir|work-tree|namespace)=.*)$/i;
// Pipeline stage state: the command word of the stage decides which words filter. A stage whose . is filtered (find with a name
// pattern, grep -l with a pattern, Get-ChildItem -Include/-Filter) does not hand . on to a later rm.
const newStage = () => ({ kind: null, dot: false, hard: false });
function stageKindOf(lw, ps) {
  if (lw === 'find') return 'find';
  if (lw === 'grep' || lw === 'egrep' || lw === 'fgrep') return 'grep';
  if (ps && (lw === 'get-childitem' || lw === 'gci' || lw === 'ls' || lw === 'dir')) return 'gci';
  return null;
}
function markStageWord(st, w) {
  if (st.kind === 'find') return markFindWord(st, w);
  if (st.kind === 'grep' && st.takesPat) { st.takesPat = false; if (!isFilterPattern(w, true)) st.all = true; }
  if (st.kind === 'grep' && w[0] === '-' && w.length >= 2) {
    if (w === '-e' || w === '--regexp') st.takesPat = true;
    if (w === '--file') { st.all = true; return; } // a pattern file may hold an empty line: no filter
    if (w[1] !== '-') {
      // GNU grep: the last of -l / -L wins; read the cluster left to right. The first e or f takes the rest of the word (or the
      // next word) as its value: f is a pattern file (no filter), e a pattern (attached or next word); later letters are that value.
      for (let j = 1; j < w.length; j++) {
        const ch = w[j];
        if (ch === 'f') { st.all = true; break; }
        if (ch === 'e') {
          if (j === w.length - 1) st.takesPat = true;
          else if (!isFilterPattern(w.slice(j + 1), true)) st.all = true;
          break;
        }
        if (ch === 'l') st.list = true; else if (ch === 'L') st.list = false; else if (ch === 'v') st.invert = true;
      }
      return;
    }
    if (w === '--files-with-matches') { st.list = true; return; }
    // long options may be abbreviated (--inv, --files-without)
    if (w.length >= 5 && '--invert-match'.startsWith(w)) { st.invert = true; return; }
    if (w.length >= 8 && '--files-without-match'.startsWith(w)) { st.list = false; return; }
  } else if (st.kind === 'grep' && w[0] !== '-' && !isTarget(w, false) && isFilterPattern(w, true)) st.pattern = true;
  if (st.kind === 'gci') {
    const gciValue = (v) => { if (isTarget(v, false)) st.hard = true; else if (isFilterPattern(v)) st.filter = true; };
    if (st.takes) { st.takes = false; gciValue(w); return; }
    if (w.length >= 2 && isPsDash(w[0])) {
      const colon = w.indexOf(':');
      const name = (colon < 0 ? w : w.slice(0, colon)).slice(1).toLowerCase();
      if (name === 'include' || name === 'filter') { if (colon >= 0) gciValue(w.slice(colon + 1)); else st.takes = true; return; }
    }
  }
  if (isTarget(w, false)) { if (w === '.') st.dot = true; else st.hard = true; }
}
function stageReaches(st) {
  if (st.hard) return true;
  if (!st.dot) return false;
  if (st.kind === 'find') return st.out || !st.filter;
  if (st.kind === 'gci') return !st.filter;
  if (st.kind === 'grep') return !(st.list && st.pattern && !st.invert && !st.all);
  return true;
}

// After an option word that ends at i: is its value empty? `=` then nothing, or an empty quote pair (after optional blanks).
function emptyValueFollows(text, i) {
  const n = text.length;
  let j = i;
  if (text[j] === '=') { j++; if (j >= n || /\s/.test(text[j])) return true; }
  else while (j < n && (text[j] === ' ' || text[j] === '\t')) j++;
  return (text[j] === '"' || text[j] === "'") && text[j + 1] === text[j];
}

// xargs options that take a value. A value counts as a word only when the next token holds a non-break character: `-I {}`, `-I{}`
// and `-I '{}'` give no value word, so the command word after them must not be eaten.
const XARGS_OPT_VALUE = new Set(['-a', '-d', '-E', '-I', '-L', '-n', '-P', '-s', '--arg-file', '--delimiter', '--max-args', '--max-procs', '--max-chars', '--process-slot-var']);
const XARGS_OPT_EQ = new Set(['--eof', '--replace', '--max-lines']);
// After an option word that ends at i: does its value produce a word? Skips one `=` or the blanks, then scans one token.
function xargsValueWord(text, i) {
  const n = text.length;
  let j = i;
  if (text[j] === '=') j++;
  else while (j < n && (text[j] === ' ' || text[j] === '\t')) j++;
  let has = false, q = null;
  for (; j < n; j++) {
    const c = text[j];
    if (q) { if (c === q) q = null; else if (!isBreakChar(c)) has = true; continue; }
    if (c === '"' || c === "'") { q = c; continue; }
    if (c === ' ' || c === '\t' || c === ';' || c === '|' || c === '&' || c === '\n' || c === '\r') break;
    if (!isBreakChar(c)) has = true;
  }
  return has ? j : -1; // the end of the value token, or -1 when it holds no word
}

function deleteDeny(text, ps) {
  const runs = { rm: null, rd: null, ri: null, rdx: null, find: null, cdel: null };
  let stage = newStage(); // the current pipeline stage: its command kind and which targets it named
  let pipeOpen = false; // a single | was seen and no word since: a Bash newline or a PowerShell & call operator continues the pipeline
  let pipeTarget = false; // an earlier stage of the current pipeline had a target
  let commaOpen = false; // an unquoted , was seen and no word since: a PowerShell newline continues the list
  let held = false; // PowerShell: a target of the statement before a newline; a line that starts with | continues that pipeline
  let nlOpen = false; // a PowerShell newline was read and no word since
  let heldDot = false; // PowerShell: the statement before a newline ended in a filtered . (a leading | hands it to the next stage)
  let pendingDot = false; // the previous stage named a filtered . and is not yet consumed by a delete stage
  let loopDepth = 0; // Bash: depth of the `while` loop(s) a pipe fed with a target, up to their `done`: every rm / Remove-Item in the body gets that target
  let loopArmed = false; // the piped while head, or a for head whose list holds a target, ended: the next `do` opens the body (depth 1)
  let afterKw = false; // the previous word was a do / then / else at command position: a `for` right after it is a loop head
  const onWord = (w, bare) => {
    const kind = deleteKind(w);
    if (kind) {
      // rd / rmdir is cmd's `rd /s` and also PowerShell's alias of Remove-Item: it opens both runs.
      // `bare` = the bare, unquoted command word of its segment. Only such a run may close at a separator: a stored or
      // aliased delete word can run after the separator, so its run stays open (fails closed).
      for (const k of kind === 'rd' ? ['rd', 'ri'] : kind === 'del' ? ['ri', 'cdel'] : [kind]) {
        if (!runs[k]) runs[k] = { rec: false, force: false, target: false, bare };
        else if (!bare) runs[k].bare = false;
        // Pipeline carry (in unclean text: any earlier target) and find-run carry hand a target to the delete word.
        if ((k === 'rm' || k === 'ri') && (pipeTarget || loopDepth > 0 || (!clean && stageReaches(stage)) ||
          (quote !== null && stage.qDepth > 0))) runs[k].target = true;
        if (k === 'rm' && runs.find && findReaches(runs.find)) runs.rm.target = true;
      }
      return null;
    }
    for (const k of ['rm', 'rd', 'ri', 'rdx', 'find', 'cdel']) if (runs[k] && markWord(k, runs[k], w)) return k;
    return null;
  };
  const n = text.length;
  const clean = isCleanText(text, ps, true);
  let quote = null;
  let ws = -1;
  let gitOpts = false; // right after `git` (and its options): the next word may be a global option
  let valueEnd = -1; // end of the last git option value
  let optValue = false; // the previous word was a git option that takes a separate value
  let cmdPos = true; // no word yet in this segment, apart from prefix words (PREFIX_WORDS, git global options)
  let xargsWin = false; // the command word was xargs: its options and prefix words come before the command it runs
  let xargsSkip = 0; // end index of the value token of the last xargs value option; words ending before it are skipped
  for (let i = 0; i <= n; i++) {
    if (i < n && !isBreakChar(text[i])) { if (ws < 0) ws = i; continue; }
    if (ws >= 0) {
      const w = text.slice(ws, i);
      // PowerShell redirect-all-streams (`*>`, `*>>`, `*>&1`): a lone `*` right before `>` that starts a word is the operator, not a target.
      // Only in clean text and outside quotes: inside a quoted inner bash command the `*` is a glob.
      const redirect = ps && clean && quote === null && w === '*' && text[i] === '>' && (ws === 0 || isSpace(text[ws - 1]));
      const nq = (ch) => ch === undefined || (ch !== '"' && ch !== "'" && ch !== '=');
      const bare = clean && quote === null && cmdPos && nq(text[ws - 1]) && nq(text[i]);
      // `${HOME}` (and `${env:...}`): the word inside the braces, closed by a word break, is judged as `$` + word.
      // A separator right after the `}` (`${HOME}\`, `${HOME}/`) stays part of the word when a break follows it.
      let wj = w;
      if (!redirect && ws >= 2 && text[ws - 1] === '{' && text[ws - 2] === '$' && text[i] === '}') {
        let e = i + 1;
        while (e < n && (text[e] === '\\' || text[e] === '/')) e++;
        if (e > i + 1) while (e < n && '*?.[]'.includes(text[e])) e++; // a wildcard tail after a separator: `${HOME}/*`
        if (e >= n || isBreakChar(text[e])) wj = '$' + w + text.slice(i + 1, e);
      }
      const k = redirect ? null : onWord(wj, bare);
      const wasCmd = cmdPos;
      if (cmdPos) {
        const lw = w.toLowerCase();
        if (optValue) { optValue = false; valueEnd = i; }
        else if (valueEnd >= 0 && text[ws - 1] === '=' && ws - 1 === valueEnd) valueEnd = i; // `-c name=value`: `=` splits the value into words
        else if (gitOpts && (w === '-C' || GIT_OPT_VALUE.has(lw))) optValue = true;
        else if (gitOpts && GIT_OPT_FLAG.test(w)) { /* stays in the prefix */ }
        else if (PREFIX_WORDS.has(lw)) gitOpts = lw === 'git';
        else cmdPos = false;
      }
      // The stage is the delete stage only when its command word (the word that ended command position, or the command that
      // follows xargs and its options) is a delete command. A delete word as an argument does not count.
      if (!redirect) {
        let cmdWord = false;
        if (wasCmd && !cmdPos) { cmdWord = true; if (w === 'xargs') { xargsWin = true; cmdWord = false; } }
        else if (xargsWin) {
          if (xargsSkip > 0 && i <= xargsSkip) { /* inside the value token of an xargs option */ }
          else if (w[0] === '-') {
            if ((XARGS_OPT_VALUE.has(w) || (XARGS_OPT_EQ.has(w) && text[i] === '=')) && (xargsSkip = xargsValueWord(text, i)) < 0) xargsSkip = 0;
          } else if (!(PREFIX_WORDS.has(w.toLowerCase()) || w === 'xargs')) { cmdWord = true; xargsWin = false; }
        }
        if (cmdWord && deleteKind(wj)) stage.del = true;
      }
      if (!redirect) {
        if (clean && quote === null && !ps) {
          const lw = w.toLowerCase();
          const wasAfter = afterKw;
          afterKw = wasCmd && !cmdPos && (lw === 'do' || lw === 'then' || lw === 'else');
          if (lw === 'for' && ((wasCmd && !cmdPos) || wasAfter)) stage.forList = true; // its list words mark stage.hard / stage.dot
        } else if (clean && quote !== null && !ps) {
          // A quoted shell call (`bash -c '...'`) is one stage: separators inside it are not read. A `for` opens a list window
          // that the next quoted `do` closes; a target word inside it arms the body (stage.qDepth > 0) up to its `done`.
          const lw = w.toLowerCase();
          // Only `for NAME in LIST` is a loop head: the second word after `for` must be `in`, targets are read after it.
          if (lw === 'for') { stage.qWin = true; stage.qHit = false; stage.qPos = 0; }
          else if (lw === 'do') {
            if (stage.qWin) { stage.qWin = false; if (stage.qHit || stage.qDepth > 0) stage.qDepth = (stage.qDepth || 0) + 1; }
            else if (stage.qDepth > 0) stage.qDepth++;
          } else if (lw === 'done') { if (stage.qDepth > 0) stage.qDepth--; }
          else if (stage.qWin) { stage.qPos = (stage.qPos || 0) + 1; if (stage.qPos === 2) { if (lw !== 'in') stage.qWin = false; } else if (stage.qPos > 2 && isTarget(w, false)) stage.qHit = true; }
        }
        if (wasCmd && clean && quote === null && !ps) {
          const lw = w.toLowerCase();
          if (lw === 'while' && !cmdPos) stage.loop = true;
          // every loop body opens with a `do` at command position and ends with `done`: count those, so a loop right after do/then nests
          if (lw === 'do') { if (loopArmed) { loopArmed = false; loopDepth = 1; } else if (loopDepth > 0) loopDepth++; }
          else if (lw === 'done' && loopDepth > 0) loopDepth--;
        }
        const sk = wasCmd && !cmdPos && bare ? stageKindOf(w.toLowerCase(), ps) : null;
        if (sk) stage.kind = sk; else markStageWord(stage, wj);
        // grep -e / --regexp whose value is empty or an empty quote (`-e''`, `-e ''`, `--regexp=`): the pattern matches everything
        if (stage.kind === 'grep' && stage.takesPat && emptyValueFollows(text, i)) { stage.takesPat = false; stage.all = true; }
      }
      ws = -1;
      pipeOpen = false; commaOpen = false; held = false; nlOpen = false; heldDot = false;
      if (k) return DELETE_KINDS[k];
    }
    // find's , operator and ( ) groups (quoted or not) can widen what -delete reaches: the open find run / stage gets no filter.
    if (i < n && ',()'.includes(text[i])) {
      for (const f of [runs.find, stage.kind === 'find' ? stage : null]) if (f) { f.negated = true; f.filter = false; }
    }
    if (!clean || i >= n) continue;
    const c = text[i];
    if (c === '"' || c === "'") { if (quote === null) quote = c; else if (quote === c) quote = null; continue; }
    if (quote !== null) {
      // A quoted | is a regex alternation (an empty branch matches everything): words split at it, so it is judged here.
      // Likewise a quoted ( or { (group, optional group, {0,} repeat) can make the pattern match everything: no filter.
      if (c === '(' || c === '{') { if (stage.kind === 'grep') stage.all = true; }
      if (c === '|') {
        if (stage.kind === 'grep') stage.all = true;
        for (const f of [runs.find, stage.kind === 'find' ? stage : null]) if (f && f.expectRe) { f.negated = true; f.filter = false; }
      }
      continue;
    }
    if (c === ',') commaOpen = true;
    const sep = c === ';' || (c === '|' && text[i - 1] !== '>') || (c === '\n' && !(ps && commaOpen)) ||
      (c === '&' && !'<>'.includes(text[i - 1] ?? 'x') && !'<>'.includes(text[i + 1] ?? 'x'));
    if (sep) {
      // A single | (not ||, not >|) ends a pipeline stage and hands its target on; |& is the same pipe. Any other separator ends the
      // pipeline, with two exceptions: a newline right after an open | (both shells) and a PowerShell & call operator right after |.
      // PowerShell also: a newline right after an unquoted , continues the list (not a separator), and a line that starts with |
      // continues the statement before it (held / nlOpen carry its target to that |).
      if (c === '|' && text[i + 1] !== '|' && text[i - 1] !== '|') {
        // A filtered . only counts for the stage right before the delete: a stage in between (no delete word) can turn the
        // matches into the folder itself, so a pending filtered . becomes a target there.
        // A leading | (nlOpen): the stage is empty, the pending dot is the one held from the line before.
        if (nlOpen) pipeTarget = pipeTarget || held;
        else if (pendingDot && !stage.del) pipeTarget = true;
        pendingDot = nlOpen ? heldDot : stage.dot && !stage.hard && !stageReaches(stage);
        heldDot = false;
        pipeTarget = pipeTarget || stageReaches(stage); stage = newStage(); pipeOpen = true;
      }
      else if (!(c === '&' && text[i - 1] === '|' && text[i - 2] !== '|' && text[i - 2] !== '>') && !(pipeOpen && (c === '\n' || (c === '&' && ps)))) {
        if (c === '\n' && ps) {
          // a dot a non-delete stage already consumed is a target now; the stage's own filtered dot waits for a leading |
          const own = stage.dot && !stage.hard && !stageReaches(stage);
          held = held || pipeTarget || stageReaches(stage) || (pendingDot && !stage.del);
          heldDot = (nlOpen && heldDot) || own;
          nlOpen = true;
        }
        // `... | while read f; do rm ...; done`: the loop head ends here; its piped target now reaches the body.
        if (stage.loop && pipeTarget && loopDepth === 0) loopArmed = true;
        // `for f in /*; do rm ...; done`: the list holds a target, so every rm in the body gets it.
        if (stage.forList && stageReaches(stage) && loopDepth === 0) loopArmed = true;
        pipeTarget = false; stage = newStage(); pendingDot = false;
      }
      if (runs.find && runs.find.bare) runs.find = null;
      cmdPos = true; gitOpts = false; optValue = false; valueEnd = -1; xargsWin = false; xargsSkip = 0;
      if (runs.rm && runs.rm.bare) runs.rm = null;
      if (runs.ri && runs.ri.bare) runs.ri = null;
      if (runs.cdel && runs.cdel.bare) runs.cdel = null;
      if (c === '\n') { if (runs.rd && runs.rd.bare) runs.rd = null; runs.rdx = null; }
      else if (c !== ';' && (!runs.rd || runs.rd.bare)) {
        // A cmd `rd /s` that crosses & or | keeps denying a drive root later on the line (crossed run).
        if (runs.rdx || (runs.rd && runs.rd.rec)) runs.rdx = { rec: true, force: true, target: false };
        runs.rd = null;
      }
    }
  }
  return null;
}

function respond(decision, reason) {
  process.stdout.write(JSON.stringify({
    hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: decision, permissionDecisionReason: reason },
  }));
}

// Deny list first, then ask list. Returns [decision, reason] or null.
function decide(text, ps) {
  for (const [re, why] of deny) if (re.test(text)) return ['deny', `Blocked by guard hook: ${why}. If you really mean it, run it yourself.`];
  let del;
  try { del = deleteDeny(text, ps); } catch { del = DELETE_KINDS.rm; } // fail closed: a crash must not mean "no decision"
  if (del) return ['deny', `Blocked by guard hook: ${del}. If you really mean it, run it yourself.`];
  const why = gitAsk(text, ps);
  if (why) return ['ask', `Guard hook: ${why}.`];
  return null;
}

// ---- Mention masking ------------------------------------------------------------------------------------------
// A "text command" only prints, searches or records its arguments and never runs them. If EVERY command in the call is
// one, the content of quoted arguments and heredoc bodies is only data and is removed before matching. In every other
// case (any other command, anything unsupported or malformed, any error) the original text is judged, as before.
// Safety property: the scanner's quote, comment and heredoc boundaries must never extend past the real shell's.

const MAX_DEPTH = 20;
const VAL_LEN = 12;

// Is this segment (a list of words) a text command? A word is { lit, val, dollar }: lit = its text if it is fully
// unquoted and literal (else null); val = approximate unquoted value of its first characters; dollar = starts with $.
function isTextCommand(w, dialect) {
  const ps = dialect === 'ps';
  const lc = (x) => (x === null ? null : ps ? x.toLowerCase() : x);
  const name = lc(w[0].lit);
  if (name === null) return false;
  const anyVal = (re) => w.some((x) => re.test(x.val));
  switch (name) {
    case 'echo': case 'cat': case 'grep': case 'findstr': return true;
    case 'write-output': case 'write-host': case 'select-string': return ps;
    case 'printf': return !ps && !anyVal(/^-v/) && !w.some((x) => x.dollar);
    case 'rg': return !anyVal(/^--(pre|hostname)/i) && !w.some((x) => x.dollar);
    case 'git': {
      // Global options that cannot start a program may stand in front of `commit`; each value must be a separate literal word.
      let k = 1;
      for (;;) {
        const o = w[k] && w[k].lit; // raw, case-sensitive in both dialects
        if (o === '--no-pager') k++;
        else if (o === '-C' || o === '--git-dir' || o === '--work-tree') { if (w[k + 1] && w[k + 1].lit !== null) k += 2; else return false; }
        else break;
      }
      return w.length > k && lc(w[k].lit) === 'commit';
    }
    case 'gh': return w.length >= 3 && ['issue', 'pr'].includes(lc(w[1].lit)) && ['create', 'edit', 'comment'].includes(lc(w[2].lit));
    default: return false;
  }
}

// Returns the command with mentions removed, or null = "judge the original text". May throw: callers treat that as null.
function maskMentions(cmd, dialect) {
  return dialect === 'ps' ? maskPowerShell(cmd) : maskBash(cmd);
}

function maskBash(cmd) {
  const n = cmd.length;
  const out = [];
  let i = 0;
  const bail = () => { throw new Error('unsupported'); };

  // Scan one command list. depth 0 = top level (ends at end of input); depth > 0 = inside $( ... ) (ends at its ")").
  function list(depth) {
    if (depth > MAX_DEPTH) bail();
    const lvl = { pending: [] };
    let words = [];
    let cur = null;
    const word = () => cur || (cur = { lit: '', val: '', dollar: false });
    const addVal = (s) => { if (cur.val.length < VAL_LEN) cur.val += s.slice(0, VAL_LEN - cur.val.length); };
    const addLit = (s) => { if (cur.lit !== null) { cur.lit += s; if (cur.lit.length > 24) cur.lit = null; } };
    const endWord = () => {
      if (!cur) return;
      words.push(cur);
      cur = null;
      // Fast exit: the first word already rules out a text command (git and gh need their next words).
      if (words.length === 1 && words[0].lit !== 'git' && words[0].lit !== 'gh' && !isTextCommand(words, 'bash')) bail();
    };
    const endSeg = () => {
      endWord();
      if (words.length && !isTextCommand(words, 'bash')) bail();
      words = [];
    };
    // A redirect operator is a word of its own, so a leading redirect makes the segment a non-text command.
    const redirect = (c) => {
      if (cur && cur.lit !== null && /^[0-9]+$/.test(cur.lit)) cur.lit = null; // fd prefix belongs to the operator
      else { endWord(); word(); cur.lit = null; }
      let op = c; i++;
      const nx = cmd[i];
      if (c === '>' && (nx === '>' || nx === '&' || nx === '|')) { op += nx; i++; }
      else if (c === '<' && (nx === '&' || nx === '>')) { op += nx; i++; }
      else if (c === '<' && nx === '<') {
        op += nx; i++;
        if (cmd[i] === '<') { op += '<'; i++; } else if (cmd[i] === '-') { op += '-'; i++; }
      }
      if (cmd[i] === '(') bail(); // <( and >(
      out.push(op);
      endWord();
      if (op === '<<' || op === '<<-') heredocStart(op === '<<-');
      return op;
    };

    // Read the delimiter word after << or <<- and queue the heredoc; its body is read at the next unquoted newline.
    function heredocStart(strip) {
      while (cmd[i] === ' ' || cmd[i] === '\t') { out.push(cmd[i]); i++; }
      const s = i;
      let delim = '';
      let quoted = false;
      for (; i < n; ) {
        const ch = cmd[i];
        if (ch === ' ' || ch === '\t' || ch === '\n' || ';&|<>()'.includes(ch)) break;
        if (ch === '$' || ch === '`') bail();
        if (ch === "'" || ch === '"') {
          const e = cmd.indexOf(ch, i + 1);
          if (e < 0) bail();
          const inner = cmd.slice(i + 1, e);
          if (/[$`\\]/.test(inner)) bail();
          delim += inner; quoted = true; i = e + 1;
        } else if (ch === '\\') {
          if (i + 1 >= n) bail();
          delim += cmd[i + 1]; quoted = true; i += 2;
        } else { delim += ch; i++; }
      }
      if (i === s || delim === '') bail();
      out.push(cmd.slice(s, i));
      lvl.pending.push({ delim, quoted, strip });
      word().lit = null;
      endWord();
    }

    for (;;) {
      if (i >= n) {
        if (depth > 0 || lvl.pending.length) bail();
        endSeg();
        return;
      }
      const c = cmd[i];
      if (c === ' ' || c === '\t') { endWord(); out.push(c); i++; continue; }
      if (c === '\n') {
        endSeg(); out.push('\n'); i++;
        if (lvl.pending.length) heredocBodies(lvl);
        continue;
      }
      if (c === ';') { endSeg(); out.push(c); i++; continue; }
      if (c === '&') {
        if (cmd[i + 1] === '&') { endSeg(); out.push('&&'); i += 2; continue; }
        if (cmd[i + 1] === '>') { // &> and &>>
          endWord(); word().lit = null; out.push('&'); i++;
          let op = '>'; i++; if (cmd[i] === '>') { op += '>'; i++; }
          out.push(op); endWord(); continue;
        }
        endSeg(); out.push(c); i++; continue;
      }
      if (c === '|') {
        endSeg();
        const k = cmd[i + 1] === '|' || cmd[i + 1] === '&' ? 2 : 1;
        out.push(cmd.slice(i, i + k)); i += k; continue;
      }
      if (c === '(') bail();
      if (c === ')') {
        if (depth === 0 || lvl.pending.length) bail();
        endSeg(); out.push(')'); i++;
        return;
      }
      if (c === '<' || c === '>') { redirect(c); continue; }
      if (c === '#' && !cur) { // comment: kept in the residual, so it is judged like any text
        let e = cmd.indexOf('\n', i); if (e < 0) e = n;
        out.push(cmd.slice(i, e)); i = e; continue;
      }
      if (c === '`') bail();
      word();
      if (c === "'") {
        const e = cmd.indexOf("'", i + 1);
        if (e < 0) bail();
        addVal(cmd.slice(i + 1, i + 1 + VAL_LEN)); cur.lit = null;
        out.push("''"); i = e + 1; continue;
      }
      if (c === '"') { cur.lit = null; dq(lvl, depth); continue; }
      if (c === '\\') {
        cur.lit = null;
        if (i + 1 < n) { addVal(cmd[i + 1]); out.push(c, cmd[i + 1]); i += 2; } else { out.push(c); i++; }
        continue;
      }
      if (c === '$') {
        const nx = cmd[i + 1];
        if (nx === "'" || nx === '{') bail();
        if (nx === '(') { cur.lit = null; subst(lvl, depth); continue; }
        if (cur.val === '') cur.dollar = true;
        cur.lit = null; addVal(c); out.push(c); i++; continue;
      }
      if (c === '=') cur.lit = null; else addLit(c);
      addVal(c); out.push(c); i++;
    }

    // $( ... ): a nested list, scanned with fresh quoting, whose commands must all be text commands too.
    function subst(lvl, depth) {
      if (cmd[i + 2] === '(' || lvl.pending.length) bail(); // $(( ... )) and heredocs still pending
      out.push('$('); i += 2;
      list(depth + 1);
    }

    // Inside "...": a backslash skips the next character; $( ) would start a nested list; backtick and ${ are unsupported.
    function dq(lvl, depth) {
      out.push('"'); i++;
      addVal(cmd.slice(i, i + VAL_LEN).replace(/\\/g, ''));
      for (;;) {
        if (i >= n) bail();
        const c = cmd[i];
        if (c === '"') { out.push('"'); i++; return; }
        if (c === '\\') { i += 2; continue; }
        if (c === '`') bail();
        if (c === '$' && cmd[i + 1] === '{') bail();
        if (c === '$' && cmd[i + 1] === '(') { subst(lvl, depth); continue; }
        i++;
      }
    }

    // Read the bodies of the pending heredocs, starting at the first character of the line after the newline. Bodies are
    // removed, the delimiter line stays. An unquoted body that could run code, or one that never ends, is unsupported.
    function heredocBodies(lvl) {
      for (const h of lvl.pending) {
        for (;;) {
          if (i >= n) bail();
          let e = cmd.indexOf('\n', i);
          const last = e < 0;
          if (last) e = n;
          const line = cmd.slice(i, e);
          const next = last ? n : e + 1;
          if ((h.strip ? line.replace(/^\t+/, '') : line) === h.delim) {
            out.push(line);
            if (!last) out.push('\n');
            i = next;
            break;
          }
          if (!h.quoted && (line.includes('$(') || line.includes('`') || line.includes('${') || line.includes('\\'))) bail();
          i = next;
        }
      }
      lvl.pending = [];
    }
  }

  list(0);
  return out.join('');
}

// PowerShell has no nested parsing in what we support: $( ), parentheses, braces, @( ), @{ } and <# #> are unsupported.
function maskPowerShell(cmd) {
  const bail = () => { throw new Error('unsupported'); };
  if (new RegExp("[\u2018-\u201E]").test(cmd)) bail(); // PowerShell treats these as quotes; not modelled
  const n = cmd.length;
  const out = [];
  let i = 0;
  let words = [];
  let cur = null;
  const word = () => cur || (cur = { lit: '', val: '', dollar: false });
  const addVal = (s) => { if (cur.val.length < VAL_LEN) cur.val += s.slice(0, VAL_LEN - cur.val.length); };
  const addLit = (s) => { if (cur.lit !== null) { cur.lit += s; if (cur.lit.length > 24) cur.lit = null; } };
  const multi = (w) => { const l = w.lit === null ? null : w.lit.toLowerCase(); return l === 'git' || l === 'gh'; };
  const endWord = () => {
    if (!cur) return;
    words.push(cur);
    cur = null;
    if (words.length === 1 && !multi(words[0]) && !isTextCommand(words, 'ps')) bail(); // fast exit
  };
  const endSeg = () => {
    endWord();
    if (words.length && !isTextCommand(words, 'ps')) bail();
    words = [];
  };

  while (i < n) {
    const c = cmd[i];
    if (c === ' ' || c === '\t') { endWord(); out.push(c); i++; continue; }
    if (c === '\n' || c === '\r' || c === ';') { endSeg(); out.push(c); i++; continue; }
    if (c === '|') { endSeg(); const k = cmd[i + 1] === '|' ? 2 : 1; out.push(cmd.slice(i, i + k)); i += k; continue; }
    if (c === '&') {
      if (cmd[i + 1] === '&') { endSeg(); out.push('&&'); i += 2; continue; }
      if (cur && cmd[i - 1] === '>') { out.push(c); i++; continue; } // 2>&1
      bail(); // call operator or background: whatever follows runs
    }
    if (c === '(' || c === ')' || c === '{' || c === '}' || c === '<') bail();
    if (c === '>') {
      if (cur && cur.lit !== null && /^[0-9]+$/.test(cur.lit)) cur.lit = null;
      else { endWord(); word(); cur.lit = null; }
      let op = c; i++;
      if (cmd[i] === '>') { op += '>'; i++; }
      out.push(op);
      if (cmd[i] === '&') { out.push('&'); i++; }
      endWord();
      continue;
    }
    if (c === '#' && !cur) { // comment: kept in the residual
      let e = cmd.indexOf('\n', i); if (e < 0) e = n;
      out.push(cmd.slice(i, e)); i = e; continue;
    }
    if (c === '-' && cmd.startsWith('--%', i)) bail();
    if ((c === '$' || c === '@') && (cmd[i + 1] === '(' || cmd[i + 1] === '{')) bail();
    if (c === '@' && (cmd[i + 1] === "'" || cmd[i + 1] === '"')) { // here-string: @'...'@ or @"..."@
      if (cur) bail();
      const q = cmd[i + 1];
      const h = cmd.startsWith('\r\n', i + 2) ? 2 : cmd[i + 2] === '\n' ? 1 : 0;
      if (!h) bail(); // the body must start on the next line
      const start = i + 2 + h;
      const close = '\n' + q + '@';
      let e = cmd.startsWith(q + '@', start) ? start - 1 : cmd.indexOf(close, start - 1);
      if (e < 0) bail();
      const body = cmd.slice(start, e + 1);
      if (new RegExp("\r(?!\n)|[\u0085\u2028\u2029]").test(body)) bail();
      if (q === '"' && (body.includes('$(') || body.includes('${'))) bail();
      word().lit = null;
      out.push('@' + q + cmd.slice(i + 2, start) + q + '@');
      i = e + 1 + 2;
      continue;
    }
    if (c === "'" || c === '"') {
      if (cur) bail(); // a quote inside a bare word: not modelled
      word(); cur.lit = null;
      let j = i + 1;
      if (c === "'") {
        for (;;) {
          const e = cmd.indexOf("'", j);
          if (e < 0) bail();
          if (cmd[e + 1] === "'") { j = e + 2; continue; }
          j = e; break;
        }
      } else {
        for (;;) {
          if (j >= n) bail();
          const d = cmd[j];
          if (d === '`') { j += 2; continue; }
          if (d === '"') { if (cmd[j + 1] === '"') { j += 2; continue; } break; }
          if (d === '$' && (cmd[j + 1] === '(' || cmd[j + 1] === '{')) bail();
          j++;
        }
      }
      addVal(cmd.slice(i + 1, i + 1 + VAL_LEN));
      out.push(c + c); i = j + 1; continue;
    }
    word();
    if (c === '`') {
      cur.lit = null;
      if (i + 1 < n) { addVal(cmd[i + 1]); out.push(c, cmd[i + 1]); i += 2; } else { out.push(c); i++; }
      continue;
    }
    if (c === '$') { if (cur.val === '') cur.dollar = true; cur.lit = null; } else if (c === '=') cur.lit = null; else addLit(c);
    addVal(c); out.push(c); i++;
  }
  endSeg();
  return out.join('');
}

let raw = '';
// Decode as UTF-8 across chunk boundaries (a multi-byte character split between two chunks must not become U+FFFD).
process.stdin.setEncoding('utf8');
process.stdin.on('data', (d) => (raw += d)).on('end', () => {
  let input;
  try { input = JSON.parse(raw); } catch { return; }
  const cmd = String(input?.tool_input?.command ?? '');
  if (!cmd.trim()) return;
  const dialect = input?.tool_name === 'PowerShell' ? 'ps' : 'bash';
  let text = null;
  try { text = maskMentions(cmd, dialect); } catch { text = null; }
  const d = decide(text ?? cmd, dialect === 'ps');
  if (d) respond(d[0], d[1]);
});
