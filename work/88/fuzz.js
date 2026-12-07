// Differential fuzz for #88: BASE guard vs HEAD guard, both judged in-process.
// Usage: node work/88/fuzz.js <base guard.js> <head guard.js> [count=100000] [seed=1]
// Exit 1 on any ask -> no decision loss that is not a `git push` with every force / main token after push's own arguments and whose line (from the git word to the LF) is not a plain span (see plainSpan), or any deny change.
const fs = require('fs');
const vm = require('vm');

function load(file) {
  const noop = function () { return this; };
  const sandbox = {
    process: { stdin: { setEncoding: noop, on: noop }, stdout: { write() {} }, stderr: { write() {} }, exit() {}, argv: [], env: {}, platform: 'win32' },
    console: { log() {}, error() {} },
    require,
  };
  const ctx = vm.createContext(sandbox);
  // a file path, or `git:<ref>` to read hooks/guard.js at that commit (no copy on disk)
  const src = file.startsWith('git:') ? require('child_process').execFileSync('git', ['show', `${file.slice(4)}:hooks/guard.js`], { encoding: 'utf8', maxBuffer: 1 << 26 }) : fs.readFileSync(file, 'utf8');
  vm.runInContext(src.replace(/^#!.*\n/, ''), ctx, { filename: file });
  return vm.runInContext(`(cmd, ps) => {
    let text = null;
    try { text = maskMentions(cmd, ps ? 'ps' : 'bash'); } catch { text = null; }
    const d = decide(text ?? cmd, ps);
    return d ? [d[0], String(d[1])] : null;
  }`, ctx);
}

function mulberry32(a) {
  return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

const SUBS = ['checkout', 'switch', 'restore', 'clean', 'reset', 'branch', 'stash', 'push'];
const OPTS = {
  checkout: ['-f', '--force', '-b', '-B', '--orphan', '--pathspec-from-file=l', '-q', '--', '-fq', '-bf', '.', '-p', '--detach'],
  switch: ['-f', '--force', '-c', '-C', '--discard-changes', '--discard', '-q', '--detach', '-fc', '--'],
  restore: ['--staged', '--worktree', '-S', '-W', '-SW', '-s', '--source', 'HEAD', '--', '.', '-q', '--pathspec-from-file=l', '-f'],
  clean: ['-f', '-fd', '-n', '-d', '-dn', '-x', '-e', '--exclude', '--force', '-ndf', '-i', '-q', '--', '--dry-run', '-xdf'],
  reset: ['--hard', '--soft', '--mixed', '--merge', '--keep', '-q', 'HEAD~1', 'HEAD', '--hard-x', '--', '-p'],
  branch: ['-D', '-d', '-m', '-M', '-f', '--force', '-a'],
  stash: ['drop', 'clear', 'pop', 'list', 'push', '-u', 'apply'],
  push: ['--force', '-f', '--force-with-lease', 'origin', 'main', 'feature', '-u', '--delete', 'master'],
};
// real quoted arguments holding separators or an LF (round 5), plain, and non-plain words that make the line read to its end
const RQUOTES = ['"a;b"', "'; '", "'| '", '"ci.skip; x"', '"a\nb"', "'a\nb'", '$x', '%', 'é'];
// lines before the git line with an odd quote: a comment or a Bash heredoc body (round 5)
const ODDPRE = ['# say "hi\n', "# it's\n", "echo a #'\n", "git commit -F- <<EOF\nDon't\nEOF\n"];
const PATHS = ['a.js', 'src', 'b/c.txt', 'main', 'feature', 'x', 'HEAD~2', '.', 'origin/main', 'pats'];
const REDIRS = ['>x', '>>x', '2>x', '2> x', '<x', '2>&1', '>&2', '&>x', '*>x', '2>/dev/null', '> log'];
const SEPS = ['\n', '\r\n', ' ; ', ' && ', ' || ', ' | ', ' & ', ' # ', '\n\n', ';', ' |& '];
const CONTS = ['\\\n', '`\n', '`\r\n', '\\\r\n'];
const FOLLOW = ['tail -f log', 'rm -f x', 'grep -f pats', 'curl -fsSL https://x.y', 'Select-Object -First 5', 'git status', 'ls -F', 'echo --hard', 'git log --force', 'make -f Makefile'];
// dialect-tagged balanced escaped-quote parts (b = Bash, p = PowerShell), escaped separators and block comments
const EQUOTES = [['\\"x" ; "', 'b'], ['"a\\" ; "', 'b'], ["\\'x' ; '", 'b'], ['`"x" ; "', 'p'], ['"a`" ; "', 'p']];
const ESEPS = [['\\;', 'b'], ['\\|', 'b'], ['\\&', 'b'], ['`;', 'p'], ['`|', 'p']];
const CMTS = ['<# n #>', '<# n\n#>'];
// command substitutions holding a separator (never an end of the outer arguments); b = Bash only, p = PowerShell only, '' = both
// odd spans the real shell reads differently (Bash >| and "x #y", PowerShell backtick-space, --%, typographic quotes, NBSP before #): none holds a
// force word itself; they only move where push's arguments really end. d = dialect they are meaningful in ('' = both).
const ODDS = [['>| out', 'b'], ['2>| out', 'b'], ['\\ #y', 'b'], ['\\\t#y', 'b'], ['x #y', 'b'], ['x\u000b#y', 'b'], ['x\f#y', 'b'], ['x` #y', 'p'], ['--%', 'p'], ['‘a;b’', 'p'], ['“a;b”', 'p'], ['„a;b”', 'p'], ['‘a\'\';b’', 'p'], ['a\r', ''], ['x #y', 'p']];
const SUBSTS = [['"$(a "x;y")"', ''], ['"`a "x;y"`"', 'b'], ['${x:-a;b}', 'b'], ['<(a; b)', 'b'], ['{a; b}', 'p'], ['@{a=1; b=2}', 'p'], ['$(a | b)', ''], ['$(a; b)', ''], ['`a; b`', 'b'], ['(a | b)', 'p'], ['$( $(a | b) ; c )', '']];

// Spell a word: plain, fully quoted, partly quoted, Bash $'..', Bash backslash inside, PowerShell backtick inside.
const OPTWORD = (w) => w.startsWith('-') || ['drop', 'clear', 'pop', 'list'].includes(w) || /^[a-z]+$/.test(w);
// The generator spells each word for both tools; `$'..'` and a backslash inside are Bash forms, a backtick inside is a PowerShell form.
// Such a spelling is a different word in the other dialect, so the push tag (pushTag) only counts it as the plain word in its own dialect.
function spell(w, r, isSub, ps) {
  const x = spell0(w, r, isSub);
  return x.d && x.d !== (ps ? 'p' : 'b') ? { t: w, d: '' } : x;
}
function spell0(w, r, isSub) {
  if (!OPTWORD(w) && !isSub) return { t: w, d: '' };
  const p = r();
  if (p < 0.4) return { t: w, d: '' };
  if (p < 0.5) return { t: `"${w}"`, d: '' };
  if (p < 0.56) return { t: `'${w}'`, d: '' };
  if (w.length > 2 && p < 0.66) return { t: `${w.slice(0, 2)}"${w.slice(2)}"`, d: '' };
  if (p < 0.72) return { t: `"${w[0]}"${w.slice(1)}`, d: '' };
  if (p < 0.8) return { t: `$'${w}'`, d: 'b' };
  if (w.length > 2 && p < 0.88) { const k = 1 + Math.floor(r() * (w.length - 1)); return { t: w.slice(0, k) + '\\' + w.slice(k), d: 'b' }; }
  if (w.length > 2) { const k = 1 + Math.floor(r() * (w.length - 1)); return { t: w.slice(0, k) + '`' + w.slice(k), d: 'p' }; }
  return { t: w, d: '' };
}

function gen(r, ps) {
  const pick = (a) => a[Math.floor(r() * a.length)];
  const sub = pick(SUBS);
  const parts = [];
  const nargs = 1 + Math.floor(r() * 6);
  for (let i = 0; i < nargs; i++) {
    const p = r();
    if (p < 0.42) { const w = pick(OPTS[sub]); const sp = spell(w, r, false, ps); parts.push({ t: ' ' + sp.t, k: 'arg', plain: w, d: sp.d }); }
    else if (p < 0.55) { const w = pick(PATHS); parts.push({ t: ' ' + w, k: 'arg', plain: w }); }
    else if (p < 0.65) parts.push({ t: ' ' + pick(REDIRS), k: 'redir' });
    else if (p < 0.7) parts.push({ t: pick(CONTS), k: 'cont' });
    else if (p < 0.76) { const [t, d] = pick(EQUOTES); parts.push({ t: ' ' + t, k: 'equote', d }); }
    else if (p < 0.82) { const [t, d] = pick(ESEPS); parts.push({ t: ' ' + t, k: 'esep', d }); }
    else if (p < 0.85) parts.push({ t: ' ' + pick(CMTS), k: 'cmt' });
    else if (p < 0.89) { const [t, d] = pick(SUBSTS); parts.push({ t: ' ' + t, k: 'subst', d }); }
    else if (p < 0.91) { const t = pick(RQUOTES); parts.push({ t: ' ' + t, k: 'rq' }); }
    else if (p < 0.94) { const [t, d] = pick(ODDS); parts.push({ t: ' ' + t, k: 'odd', d }); }
    else parts.push({ t: pick(SEPS), k: 'sep' });
  }
  if (r() < 0.5) { parts.push({ t: pick(SEPS), k: 'sep' }); parts.push({ t: ' ' + pick(FOLLOW), k: 'follow' }); }
  const pre = r() < 0.15 ? pick(['git status', 'echo hi', 'cd x']) + pick(SEPS) : r() < 0.1 ? pick(ODDPRE) : '';
  const glob = r() < 0.15 ? ' -C x' : '';
  const cmtSub = r() < 0.05 ? ' ' + pick(CMTS) : '';
  const cmd = `${pre}git${glob}${cmtSub} ${spell(sub, r, true, ps).t}${parts.map((x) => x.t).join('')}`;
  return { cmd, sub, parts, gitAt: pre.length, subAt: `${pre}git${glob}${cmtSub} `.length };
}
const forceOrMain = (w) => /^(--force|-f)$/i.test(w) || /\b(main|master)\b/i.test(w);
// Mirror of the guard's whitelist (plainTable): true when every char from the git word to the LF (Bash: LF only) is plain; a PowerShell block comment may span LFs.
function plainSpan(t, from, ps) {
  const ok = /[A-Za-z0-9 \t\-_.\/:@=,+~^*?![\]'";|&<>#]/;
  let open = false;
  let run = 0; // escape chars (backslash or backtick) just before this char; an LF after an odd run continues the line
  for (let k = 0; k < t.length; k++) {
    if (ps) {
      if (!open && t[k] === '<' && t[k + 1] === '#') open = true;
      else if (open && t[k] === '#' && t[k + 1] === '>') open = false;
    }
    if (k < from) continue;
    const c = t[k];
    if (c === '\n') { if (open || run % 2) { run = 0; continue; } return true; }
    run = c === '\\' || c === '`' ? run + 1 : c === '\r' ? run : 0;
    if (c === '\r') { if (t[k + 1] === '\n') continue; return false; }
    if (!ok.test(c)) return false;
    if (c === '>' && t[k + 1] === '|') return false;
    if (c === '-' && t.startsWith('--%', k)) return false;
    if (c === '#' && k > 0 && !' \t\n'.includes(t[k - 1]) && !(ps && t[k - 1] === '<')) return false;
  }
  return true;
}
// true only for push commands where no part before push's own argument end holds a force or main/master word (judged by the plain word)
function pushTag(g, ps) {
  if (g.sub !== 'push') return false;
  const dialect = ps ? 'p' : 'b';
  // a span that is not plain makes push read to the line end (fails closed): never an exception
  if (!plainSpan(g.cmd, g.gitAt, ps)) return false;
  for (const x of g.parts) {
    if (x.k === 'sep' || x.k === 'follow') return true;
    if (x.k === 'cont' && !(ps ? x.t.startsWith('`') : x.t === '\\\n')) return true;
    if ((x.k === 'equote' || x.k === 'esep' || x.k === 'subst') && x.d !== '' && x.d !== dialect) return true;
    if (x.k === 'cmt' && !ps) return true;
    if (x.k === 'arg' && (x.d === '' || x.d === dialect) && forceOrMain(x.plain)) return false;
  }
  return true;
}

const [base, head, countArg, seedArg] = process.argv.slice(2);
if (!base || !head) { console.error('usage: node fuzz.js <base guard.js> <head guard.js> [count] [seed]'); process.exit(2); }
const count = Number(countArg || 100000);
const seed = Number(seedArg || 1);
const jb = load(base);
const jh = load(head);
const rank = { deny: 2, ask: 1, allow: 0 };
let fail = false;
for (const [tool, ps] of [['Bash', false], ['PowerShell', true]]) {
  const r = mulberry32(seed + (ps ? 1000003 : 0));
  const st = { total: 0, losePush: 0, loseOther: 0, denyChange: 0, gain: 0, reason: 0 };
  const other = [];
  const push = [];
  for (let i = 0; i < count; i++) {
    const g = gen(r, ps);
    const b = jb(g.cmd, ps);
    const h = jh(g.cmd, ps);
    const bd = b ? b[0] : 'allow';
    const hd = h ? h[0] : 'allow';
    st.total++;
    if (bd === 'deny' || hd === 'deny') { if (bd !== hd) { st.denyChange++; other.push({ cmd: g.cmd, bd, hd }); } continue; }
    if (rank[bd] > rank[hd]) {
      if (pushTag(g, ps)) { st.losePush++; if (push.length < 20) push.push(g.cmd); } else { st.loseOther++; other.push({ cmd: g.cmd, bd, hd }); }
    } else if (rank[bd] < rank[hd]) st.gain++;
    else if (bd === 'ask' && b[1] !== h[1]) st.reason++;
  }
  console.log(`${tool}: ${JSON.stringify(st)}  (ask->no decision: push exception ${st.losePush}, other ${st.loseOther}; deny changes ${st.denyChange}; no decision->ask ${st.gain}; reason changes ${st.reason})`);
  for (const o of other.slice(0, 40)) console.log(`  OTHER LOSS ${o.bd}->${o.hd}: ${JSON.stringify(o.cmd)}`);
  for (const c of push) console.log(`  push exception example: ${JSON.stringify(c)}`);
  if (other.length) fail = true;
}

// Round 6: git inside a quoted string that a nested shell runs, after something that hides a quote char from the readings (odd-quote comment,
// heredoc, here-string, a quote inside "$(...)") or typographic quotes. The token lies in push's own arguments, so HEAD must ask whenever BASE asks.
{
  const NL = (r) => (r() < 0.3 ? '\r\n' : '\n');
  const TOK = ['--force', '-f', 'main', 'master', '--force-with-lease'];
  const MID = ['a;b', 'a|b', 'x y;z', 'a&b'];
  const stats = {};
  const bad = [];
  for (const [tool, ps] of [['Bash', false], ['PowerShell', true]]) {
    const r = mulberry32(seed + 77 + (ps ? 1000003 : 0));
    const pick = (a) => a[Math.floor(r() * a.length)];
    let n = 0, asked = 0;
    for (let i = 0; i < Math.max(1000, Math.floor(count / 5)); i++) {
      const tok = pick(TOK), mid = pick(MID), extra = r() < 0.5 ? ' x' : '';
      let cmd;
      const kind = Math.floor(r() * 6);
      if (!ps) {
        const sh = pick(['bash -c', 'sh -c', 'bash -lc', 'zsh -c']);
        const inner = `git push origin "'"${mid}"'" ${tok}${extra}`;
        const call = `${sh} '${inner}'`;
        const pre = [`# it's${NL(r)}`, `x="$(echo "'")"; `, `cat <<EOF\nit's\nEOF\n`, `echo a # it's${NL(r)}`, `cat <<'EOF'\n"it's\nEOF\n`, `# "${NL(r)}`][kind];
        cmd = pre + call;
      } else {
        const sh = pick(['powershell -c', 'pwsh -Command', 'Invoke-Expression', 'iex', 'powershell -Command']);
        const inner = `git push origin ''${mid}'' ${tok}${extra}`;
        const call = `${sh} '${inner}'`;
        const pre = [`# it's${NL(r)}`, `$x = "$(echo "'")"; `, `$x = @'\nit's\n'@\n`, `<# it's #>${NL(r)}`, `$x = @"\nit's\n"@\n`, ''][kind];
        cmd = kind === 5 ? `${pick(['iex', 'Invoke-Expression'])} \u2018git push origin ''${mid}'' ${tok}${extra}\n\u2019` : pre + call;
      }
      n++;
      const b = jb(cmd, ps);
      const h = jh(cmd, ps);
      const bd = b ? b[0] : 'allow';
      const hd = h ? h[0] : 'allow';
      if (bd === 'ask' && hd === 'allow') bad.push(cmd);
      if (hd === 'ask') asked++;
    }
    stats[tool] = { total: n, headAsks: asked };
  }
  console.log(`nested-shell parts: ${JSON.stringify(stats)}; ask->no decision: ${bad.length}`);
  for (const c of bad.slice(0, 20)) console.log(`  NESTED LOSS: ${JSON.stringify(c)}`);
  if (bad.length) fail = true;
}

// Round 7: push's own arguments start on a later line than the git word (a quoted LF in a git option value), with a non-plain char on the push line.
{
  const TOK = ['--force', '-f', 'main', 'master', '--force-with-lease'];
  const SHIFT = ["\"$(echo \"'\")\"';\"", "\"`echo \"'\"`\"';\"", '"a\\"b;"', '\u2018a;b\u2019', 'x\\ ;y'];
  const bad = [];
  let total = 0;
  for (const [tool, ps] of [['Bash', false], ['PowerShell', true]]) {
    const r = mulberry32(seed + 99 + (ps ? 1000003 : 0));
    const pick = (a) => a[Math.floor(r() * a.length)];
    for (let i = 0; i < Math.max(1000, Math.floor(count / 5)); i++) {
      const q = pick(["'", '"']);
      const nl = r() < 0.3 ? '\r\n' : '\n';
      const opt = pick(['-C ' + q + 'a' + nl + 'b' + q, '-c ' + q + 'x=a' + nl + 'b' + q, '--git-dir=' + q + 'a' + nl + 'b' + q]);
      const sh = pick(SHIFT);
      const cmd = 'git ' + opt + ' push origin ' + sh + ' ' + pick(TOK) + (r() < 0.5 ? ' y' : '');
      total++;
      const b = jb(cmd, ps);
      const h = jh(cmd, ps);
      if ((b ? b[0] : 'allow') === 'ask' && !(h && h[0] !== 'allow')) bad.push(cmd);
    }
  }
  console.log('quoted-LF-before-push part: ' + total + ' cases; ask->no decision: ' + bad.length);
  for (const c of bad.slice(0, 20)) console.log('  LF LOSS: ' + JSON.stringify(c));
  if (bad.length) fail = true;
}
process.exit(fail ? 1 : 0);
