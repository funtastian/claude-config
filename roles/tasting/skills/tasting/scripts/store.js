// The tasting's store: tasting/<repo>/<issue>/ in the private claude-home repo of the plugin's owner.
//   item.json, trace.md, diff.patch: written when an item finishes. verdicts.json: written by the tasting.
// Always works in its own temporary clone, never in the user's checkout. Env, for tests and unusual setups: TASTING_GIT (host), TASTING_BRANCH.
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const trace = require('./trace.js');

const OWNER = require('../../../../.claude-plugin/plugin.json').author.name;
const HOME = `${OWNER}/claude-home`;
const url = (repo) => `${process.env.TASTING_GIT || 'https://github.com'}/${repo}`;

const sh = (cmd, args) => execFileSync(cmd, args, { encoding: 'utf8', timeout: 60000, maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, GIT_TERMINAL_PROMPT: '0' } });
const gh = (...a) => JSON.parse(sh('gh', ['api', ...a]));
// The line that says what went wrong; git prints warnings and progress before it.
function why(e) {
  const lines = String(e.stderr || e.message).split('\n').filter((l) => l.trim());
  return trace.mask(lines.find((l) => /^(fatal|error|gh|remote: error):/i.test(l)) || lines.pop() || 'unknown error').slice(0, 200);
}
const json = (f, none) => (fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : none);
const put = (f, x) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, typeof x === 'string' ? x : `${JSON.stringify(x, null, 1)}\n`); };

function open(io = {}) {
  if ((io.gh || gh)(`repos/${HOME}`).private !== true) throw new Error(`${HOME} is not private; traces are never saved there`);
  const home = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'tasting-')), 'home').replace(/\\/g, '/');
  try {
    sh('git', ['clone', '-q', '--depth', '1', ...(process.env.TASTING_BRANCH ? ['-b', process.env.TASTING_BRANCH] : []), url(HOME), home]);
  } catch (e) { close(home); throw e; }
  return home;
}
const close = (home) => fs.rmSync(path.dirname(home), { recursive: true, force: true, maxRetries: 3 });

function push(home, message, ...paths) {
  const git = (...a) => sh('git', ['-C', home, ...a]);
  git('add', '-A', '--', ...paths);
  if (!git('diff', '--cached', '--name-only').trim()) return false;
  git('commit', '-q', '-m', message);
  for (let i = 1; ; i++) {
    try { git('push', '-q', 'origin', 'HEAD'); return true; } catch (e) {
      if (i === 3) throw e;
      git('pull', '-q', '--rebase'); // another session saved at the same time
    }
  }
}

// Saves one finished item. Returns one line and never throws: an item does not wait for the tasting.
function save(wt, n, item, io = {}) {
  let home;
  try {
    const pack = trace.pack(wt, n, item.base);
    if (!pack) return 'TRACE NOT SAVED no trace on this machine';
    home = open(io);
    const rel = `tasting/${item.repo.split('/')[1]}/${n}`;
    const dir = path.join(home, rel);
    const { date } = json(path.join(dir, 'item.json'), item);
    const { base, ...rest } = item;
    put(path.join(dir, 'item.json'), { ...rest, date });
    put(path.join(dir, 'trace.md'), `${pack.trace}\n`);
    put(path.join(dir, 'diff.patch'), pack.diff);
    if (sh('git', ['-C', home, 'status', '--porcelain', '--', rel]).trim()) fs.rmSync(path.join(dir, 'verdicts.json'), { force: true }); // they judged an earlier trace
    push(home, `tasting: ${item.repo.split('/')[1]} ${n}`, rel);
    return `trace saved: ${HOME} ${rel}`;
  } catch (e) {
    return `TRACE NOT SAVED ${why(e)}`;
  } finally { if (home) close(home); }
}

// Every saved item, oldest first.
function items(home) {
  const root = path.join(home, 'tasting');
  const dirs = fs.existsSync(root) ? fs.readdirSync(root).filter((d) => fs.statSync(path.join(root, d)).isDirectory()) : [];
  return dirs.flatMap((r) => fs.readdirSync(path.join(root, r)).map((n) => {
    const dir = path.join(root, r, n).replace(/\\/g, '/');
    const item = json(path.join(dir, 'item.json'));
    const v = json(path.join(dir, 'verdicts.json'));
    return item && { ...item, key: `${r}#${n}`, dir, judged: Boolean(v), judge: v ? v.tokens : 0, scores: { ...(v || {}).scores, ...item.scores } };
  })).filter(Boolean).sort((a, b) => a.date.localeCompare(b.date));
}

const FIXES = 'tasting/fixes.json';
const fixes = (home) => json(path.join(home, FIXES), []);
function addFix(home, fix) {
  put(path.join(home, FIXES), [...fixes(home), fix]);
  push(home, `tasting: ${fix.type} fix`, FIXES);
}

module.exports = { OWNER, HOME, url, sh, gh, why, json, put, open, close, push, save, items, fixes, addFix };
