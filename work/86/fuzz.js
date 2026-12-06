// Differential fuzz for the guard's git rules: BASE guard vs HEAD guard, both judged in-process.
// Usage: node work/86/fuzz.js <base guard.js> <head guard.js> [count=100000] [seed=1]
// Exit 1 if any ask -> no decision loss exists that is not a `git clean` with every force token after clean's own arguments.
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
  vm.runInContext(fs.readFileSync(file, 'utf8').replace(/^#!.*\n/, ''), ctx, { filename: file });
  const judge = vm.runInContext(`(cmd, ps) => {
    let text = null;
    try { text = maskMentions(cmd, ps ? 'ps' : 'bash'); } catch { text = null; }
    const d = decide(text ?? cmd, ps);
    return d ? [d[0], String(d[1])] : null;
  }`, ctx);
  return judge;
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
const PATHS = ['a.js', 'src', 'b/c.txt', 'main', 'feature', 'x', 'HEAD~2', '.', 'origin/main', 'pats'];
const REDIRS = ['>x', '>>x', '2>x', '2> x', '<x', '2>&1', '>&2', '&>x', '*>x', '2>/dev/null', '> log'];
const SEPS = ['\n', '\r\n', ' ; ', ' && ', ' || ', ' | ', ' & ', ' # ', '\n\n', ';', ' |& '];
const CONTS = ['\\\n', '`\n', '`\r\n', '\\\r\n'];
const FOLLOW = ['tail -f log', 'rm -f x', 'grep -f pats', 'curl -fsSL https://x.y', 'Select-Object -First 5', 'git status', 'ls -F', 'echo --hard', 'git log --force', 'make -f Makefile'];
const quoteVariants = (w, r) => {
  const p = r();
  if (!w.startsWith('-') && !['drop', 'clear', 'pop', 'list'].includes(w)) return w;
  if (p < 0.55) return w;
  if (p < 0.72) return `"${w}"`;
  if (p < 0.82) return `'${w}'`;
  if (p < 0.9 && w.length > 2) return `${w.slice(0, 2)}"${w.slice(2)}"`;
  if (p < 0.95) return `"${w[0]}"${w.slice(1)}`;
  return w;
};
const isCleanForceTok = (t) => /^(--force|-[a-eg-zA-EG-Z]*[fF][a-zA-Z]*|"--force"|'--force'|"-[a-eg-zA-EG-Z]*[fF][a-zA-Z]*"|'-[a-eg-zA-EG-Z]*[fF][a-zA-Z]*')$/.test(t);

// Parts carry a kind; whether a clean force token lies inside clean's own segment depends on the tool (a continuation of the other
// dialect is a line end), so it is computed per tool by cleanTag().
function gen(r) {
  const pick = (a) => a[Math.floor(r() * a.length)];
  const sub = pick(SUBS);
  const parts = [];
  const nargs = 1 + Math.floor(r() * 6);
  for (let i = 0; i < nargs; i++) {
    const p = r();
    if (p < 0.5) parts.push({ t: ' ' + quoteVariants(pick(OPTS[sub]), r), k: 'arg' });
    else if (p < 0.7) parts.push({ t: ' ' + pick(PATHS), k: 'arg' });
    else if (p < 0.85) parts.push({ t: ' ' + pick(REDIRS), k: 'redir' });
    else if (p < 0.9) parts.push({ t: pick(CONTS), k: 'cont' });
    else parts.push({ t: pick(SEPS), k: 'sep' });
  }
  if (r() < 0.5) { parts.push({ t: pick(SEPS), k: 'sep' }); parts.push({ t: ' ' + pick(FOLLOW), k: 'follow' }); }
  const pre = r() < 0.15 ? pick(['git status', 'echo hi', 'cd x']) + pick(SEPS) : '';
  const glob = r() < 0.15 ? ' -C x' : '';
  const cmd = `${pre}git${glob} ${sub}${parts.map((x) => x.t).join('')}`;
  return { cmd, sub, parts };
}
// true if the command is a clean call with no clean force token inside clean's own arguments, for this tool
function cleanTag(g, ps) {
  if (g.sub !== 'clean') return false;
  let sep = false;
  let prev = '';
  for (let j = 0; j < g.parts.length; j++) {
    const x = g.parts[j];
    if (x.k === 'sep' || x.k === 'follow') sep = true;
    else if (x.k === 'cont') { if (!(ps ? x.t.startsWith('`') : x.t === '\
')) sep = true; }
    else if (x.k === 'arg') {
      const t = x.t.trim();
      // a quoted word followed directly by a continuation of the other dialect is one word with a stray char: not a whole quoted word
      let glued = false;
      if (/^["']/.test(t)) for (let m = j + 1; g.parts[m] && g.parts[m].k === 'cont'; m++) if (!(ps ? g.parts[m].t.startsWith('`') : g.parts[m].t === '\\\n')) glued = true;
      if (!sep && !glued && isCleanForceTok(t) && prev !== '-e' && prev !== '--exclude') return false;
      prev = t;
    }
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
  const st = { total: 0, loseClean: 0, loseOther: 0, denyChange: 0, gain: 0, reason: 0 };
  const other = [];
  const clean = [];
  for (let i = 0; i < count; i++) {
    const g = gen(r);
    const b = jb(g.cmd, ps);
    const h = jh(g.cmd, ps);
    const bd = b ? b[0] : 'allow';
    const hd = h ? h[0] : 'allow';
    st.total++;
    if (bd === 'deny' || hd === 'deny') { if (bd !== hd) { st.denyChange++; other.push({ cmd: g.cmd, bd, hd }); } continue; }
    if (rank[bd] > rank[hd]) {
      if (cleanTag(g, ps)) { st.loseClean++; if (clean.length < 20) clean.push(g.cmd); } else { st.loseOther++; other.push({ cmd: g.cmd, bd, hd }); }
    } else if (rank[bd] < rank[hd]) st.gain++;
    else if (bd === 'ask' && b[1] !== h[1]) st.reason++;
  }
  console.log(`${tool}: ${JSON.stringify(st)}  (ask->no decision: clean exception ${st.loseClean}, other ${st.loseOther}; deny changes ${st.denyChange}; no decision->ask ${st.gain}; reason changes ${st.reason})`);
  for (const o of other) console.log(`  OTHER LOSS ${o.bd}->${o.hd}: ${JSON.stringify(o.cmd)}`);
  for (const c of clean) console.log(`  clean exception example: ${JSON.stringify(c)}`);
  if (other.length) fail = true;
}
process.exit(fail ? 1 : 0);
