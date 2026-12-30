#!/usr/bin/env node
// Usage: node checks.js <worktree> -- <command and arguments>
// Runs a test, lint or build command and reuses a pass until the code, or the program that ran it, changes.
// A failure is never reused: its cause may be the machine (a missing package), which the code does not show.
const { spawnSync } = require('node:child_process');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { isRecord } = require('./merge-gate.js');

const RUNNERS = /^(pytest|python[\d.]*|py|node|npm|npx|pnpm|yarn|bun|mvn|mvnw|gradle|gradlew|make|go|cargo|dotnet|composer|phpunit|bundle|ruff|mypy|eslint|tsc|uv|tox)$/;
const TAIL = 25;

function run(argv, out = process.stdout) {
  const [wt, dash, ...words] = argv;
  if (!wt || dash !== '--' || !words.length) throw new Error('usage: checks.js <worktree> -- <command and arguments>');
  const env = {};
  while (/^[A-Za-z_]\w*=/.test(words[0] || '')) { const [k, ...v] = words.shift().split('='); env[k] = v.join('='); }
  const name = path.basename((words[0] || '').replace(/\\/g, '/')).replace(/\.(exe|cmd|bat)$/i, '');
  if (!RUNNERS.test(name)) throw new Error(`not a check command: ${words[0]}`);

  const git = (...a) => spawnSync('git', ['-C', wt, ...a], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }).stdout;
  const dirty = git('status', '--porcelain', '-uall').split('\n').filter(Boolean).map((l) => l.slice(3)).filter((f) => !isRecord(f));
  const code = git('ls-tree', '-r', 'HEAD').split('\n').filter((l) => l && !isRecord(l.split('\t')[1])).join('\n');
  const program = (env.PATH || process.env.PATH || '').split(path.delimiter).flatMap((d) => ['', '.exe', '.cmd'].map((x) => path.join(d, words[0] + x))).find((p) => fs.existsSync(p)); // `python` differs per venv
  const key = crypto.createHash('sha256').update(JSON.stringify([code, env, words, program])).digest('hex').slice(0, 20);
  const dir = path.join(path.resolve(wt, git('rev-parse', '--git-common-dir').trim()), 'kitchen-checks');
  const log = path.join(dir, `${key}.log`), meta = path.join(dir, `${key}.json`);

  let m;
  const cached = !dirty.length && fs.existsSync(meta);
  if (cached) m = JSON.parse(fs.readFileSync(meta, 'utf8'));
  else {
    fs.mkdirSync(dir, { recursive: true });
    const win = process.platform === 'win32' && !/\.exe$/i.test(words[0]); // npm and friends are .cmd files there
    if (win && words.some((w) => !/^[\w@%+=:,./\\*-]+$/.test(w))) throw new Error('unsupported characters in the command');
    const start = Date.now();
    const r = spawnSync(words[0], words.slice(1), { cwd: wt, env: { ...process.env, ...env }, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, shell: win });
    if (r.error) throw r.error;
    fs.writeFileSync(log, `${r.stdout}${r.stderr}`);
    m = { exit: r.status === null ? 1 : r.status, seconds: Math.round((Date.now() - start) / 1000) };
    if (!dirty.length && !m.exit) fs.writeFileSync(meta, JSON.stringify(m)); // uncommitted code has no stable key
  }
  const lines = fs.readFileSync(log, 'utf8').trimEnd().split('\n');
  // The verdict comes last: the roles pipe this through tail.
  out.write(`${lines.slice(-TAIL).join('\n')}\nfull output: ${log}\n${m.exit ? 'FAIL' : 'PASS'} exit ${m.exit}, ${m.seconds} s${cached ? ', reused: same code' : ''}${dirty.length ? `, with ${dirty.length} uncommitted files` : ''}\n`);
  return m.exit;
}

module.exports = { run };

if (require.main === module) {
  try { process.exitCode = run(process.argv.slice(2)); } catch (e) { console.error(e.message); process.exitCode = 2; }
}
