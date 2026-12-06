#!/usr/bin/env node
// PreToolUse guard for Bash and PowerShell tool calls (cross-platform: runs under Node on Windows, macOS and Linux).
// - Catastrophic commands (wiping a drive, home folder, everything) are denied outright.
// - Risky-but-sometimes-legit commands (push to main, force push, hard reset) make Claude ask first.
// Anything else passes through untouched. Invalid input (bad JSON, no command) → pass through (exit 0, no output).
// Text that only *mentions* a dangerous pattern (quoted arguments and heredoc bodies of print/search commands) is masked out
// before matching, but only when every command in the call is such a text command. An error while masking means the
// original command text is judged (fail closed); it never turns into a pass-through.

const dangerTarget = String.raw`(\s|=|^)("|')?(/|~|~/|\$HOME|\$env:USERPROFILE|\$env:HOMEDRIVE|\*|\.|\.\.|[A-Za-z]:\\?|[A-Za-z]:/|/c/?|/\*)("|')?(\s|;|&|\||$)`;
// Matches `git` plus any global options (-C <dir>, -c k=v, --git-dir=.., --no-pager ...) up to the subcommand. Any reading of the
// options that reveals a risky subcommand counts, so an option value may also be taken as the subcommand (fail closed).
// A backslash or backtick is read both as an escape (Bash) and as a plain character (PowerShell paths like C:\repo\), and
// $( ) / backtick substitutions may contain spaces.
const gitPiece = String.raw`(?:"(?:[^"\\\x60]|[\\\x60][\s\S])*(?:"|[\\\x60]"(?=\s|$))|'[^']*'|\$\([^)]*\)|\x60[^\x60]*\x60|[\\\x60][\s"']?|[^\s"'\\\x60]+(?![^\s"'\\\x60]))`;
const gitWord = String.raw`(?:${gitPiece}){1,64}`;
const gitGroup = String.raw`\s+-(?:${gitWord})?(?:\s+(?!-)${gitWord})?`;
const gitPrefix = String.raw`\bgit(?:${gitGroup}){0,12}\s+`;
const R = (s) => new RegExp(s, 'i'); // PowerShell -match is case-insensitive
// The caps above keep matching linear. Hitting one means the subcommand cannot be located, so these ask (fail closed) instead of passing.
const gitTooComplex = [
  R(String.raw`\bgit(?:${gitGroup}){12}\s+-`),
  R(String.raw`\bgit(?:${gitGroup}){0,12}\s+(?:${gitPiece}){64}`),
];

const deny = [
  [R(String.raw`\brm\s+(-[a-zA-Z]*r[a-zA-Z]*f|-[a-zA-Z]*f[a-zA-Z]*r|-r\s+-f|-f\s+-r|--recursive\s+--force|--force\s+--recursive)\b.*` + dangerTarget), 'Recursive force delete of a root, home or wildcard path'],
  [R(String.raw`\bRemove-Item\b(?=.*-Recurse)(?=.*-Force).*` + dangerTarget), 'Recursive force Remove-Item of a root, home or wildcard path'],
  [R(String.raw`\b(rd|rmdir)\s+/s\b.*\s[A-Za-z]:\\?(\s|$)`), 'Recursive delete of a drive root'],
  [R(String.raw`(^|[;&|]\s*)format(\.com)?\s+[A-Za-z]:|\b(Format-Volume|Clear-Disk|Initialize-Disk)\b|(^|[;&|]\s*)diskpart\b`), 'Disk formatting / partitioning'],
  [R(String.raw`\bmkfs(\.\w+)?\b|\bdd\s+.*of=/dev/`), 'Overwriting a disk device'],
  [R(String.raw`:\(\)\s*\{\s*:\|:&\s*\};:`), 'Fork bomb'],
];

const ask = [
  ...gitTooComplex.map((re) => [re, 'git command too complex to check (too many global options or an over-long option value)']),
  [R(gitPrefix + String.raw`push\b.*\s(--force|-f)(\s|$)`), 'Force push rewrites remote history (use --force-with-lease if you must)'],
  [R(gitPrefix + String.raw`push\b.*\b(main|master)\b`), 'Pushing directly to main/master'],
  [R(gitPrefix + String.raw`reset\s+--hard\b`), 'git reset --hard discards uncommitted work'],
  [R(gitPrefix + String.raw`clean\s+-[a-zA-Z]*f`), 'git clean -f permanently deletes untracked files'],
  // Case-sensitive on purpose: -D force-deletes, lowercase -d is the safe delete.
  [new RegExp(gitPrefix + String.raw`branch\s+-D\b`), 'Force-deleting a branch'],
  [R(gitPrefix + String.raw`(checkout|restore)\s+(--\s+)?\.(\s|$)`), 'Discarding all local changes'],
];

function respond(decision, reason) {
  process.stdout.write(JSON.stringify({
    hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: decision, permissionDecisionReason: reason },
  }));
}

// Deny list first, then ask list. Returns [decision, reason] or null.
function decide(text) {
  for (const [re, why] of deny) if (re.test(text)) return ['deny', `Blocked by guard hook: ${why}. If you really mean it, run it yourself.`];
  for (const [re, why] of ask) if (re.test(text)) return ['ask', `Guard hook: ${why}.`];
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
    case 'git': return w.length >= 2 && lc(w[1].lit) === 'commit';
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
process.stdin.on('data', (d) => (raw += d)).on('end', () => {
  let input;
  try { input = JSON.parse(raw); } catch { return; }
  const cmd = String(input?.tool_input?.command ?? '');
  if (!cmd.trim()) return;
  const dialect = input?.tool_name === 'PowerShell' ? 'ps' : 'bash';
  let text = null;
  try { text = maskMentions(cmd, dialect); } catch { text = null; }
  const d = decide(text ?? cmd);
  if (d) respond(d[0], d[1]);
});
