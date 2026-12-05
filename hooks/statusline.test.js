const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync, execFileSync } = require('child_process');

const SCRIPT = path.join(__dirname, 'statusline.js');
const PC_SCRIPT = path.join(os.homedir(), '.claude', 'statusline.js');
const run = (input, script = SCRIPT) => spawnSync(process.execPath, [script], { input, encoding: 'utf8' });
const tmp = (name) => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'sl-')); const p = path.join(d, name); fs.mkdirSync(p); return p; };
const git = (cwd, ...a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { cwd, stdio: 'ignore' });
const repo = (name, dirty) => {
  const p = tmp(name);
  git(p, 'init', '-b', 'main');
  fs.writeFileSync(path.join(p, 'a.txt'), '1');
  git(p, 'add', '.'); git(p, 'commit', '-m', 'init');
  if (dirty) fs.writeFileSync(path.join(p, 'a.txt'), '2');
  return p;
};
const input = (dir, extra = {}) => JSON.stringify({ model: { display_name: 'Opus 5.5' }, context_window: { used_percentage: 42.4 }, workspace: { current_dir: dir }, ...extra });

test('dirty repo prints model, ctx, folder and branch with star', () => {
  assert.strictEqual(run(input(repo('claude-config', true))).stdout, 'Opus 5.5 | ctx 42% | claude-config | main*');
});

test('clean repo prints branch without star', () => {
  assert.strictEqual(run(input(repo('claude-config', false))).stdout, 'Opus 5.5 | ctx 42% | claude-config | main');
});

test('no model, no context, non-git folder prints only the folder', () => {
  const dir = tmp('scratch');
  assert.strictEqual(run(JSON.stringify({ workspace: { current_dir: dir } })).stdout, 'scratch');
});

test('context percentage rounds half up', () => {
  assert.match(run(input(tmp('x'), { context_window: { used_percentage: 42.5 } })).stdout, /ctx 43%/);
});

test('empty input exits 0 with empty stderr', () => {
  const r = run('');
  assert.strictEqual(r.status, 0); assert.strictEqual(r.stderr, '');
});

test('invalid JSON exits 0 with empty stderr', () => {
  const r = run('{not json');
  assert.strictEqual(r.status, 0); assert.strictEqual(r.stderr, '');
});

test('output matches the PC status line script on the same inputs', { skip: !fs.existsSync(PC_SCRIPT) }, () => {
  const inputs = [input(repo('claude-config', true)), input(repo('claude-config', false)), JSON.stringify({ workspace: { current_dir: tmp('scratch') } })];
  for (const i of inputs) assert.strictEqual(run(i).stdout, run(i, PC_SCRIPT).stdout);
});

test('cloud settings wire a command status line to an installed script', () => {
  const s = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'cloud', 'settings.json'), 'utf8'));
  assert.strictEqual(s.statusLine.type, 'command');
  assert.match(s.statusLine.command, /\.claude\/statusline\.js/);
  const setup = fs.readFileSync(path.join(__dirname, '..', 'cloud', 'setup.sh'), 'utf8');
  assert.match(setup, /fetch hooks\/statusline\.js\s+"\$C\/statusline\.js"/);
});

const bash = spawnSync('bash', ['-c', 'true']).status === 0;
test('setup survives a failed download and still installs the rest', { skip: !bash }, () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'home-'));
  const bin = fs.mkdtempSync(path.join(os.tmpdir(), 'bin-'));
  // Fake curl: fails for the status line, succeeds (writes the -o file) for everything else.
  fs.writeFileSync(path.join(bin, 'curl'), '#!/usr/bin/env bash\nout=""; url=""\nwhile [ $# -gt 0 ]; do [ "$1" = -o ] && { out="$2"; shift; } || url="$1"; shift; done\ncase "$url" in *statusline.js) exit 22;; esac\necho ok > "$out"\n', { mode: 0o755 });
  const r = spawnSync('bash', [path.join(__dirname, '..', 'cloud', 'setup.sh')], { encoding: 'utf8', env: { ...process.env, HOME: home, PATH: bin + path.delimiter + process.env.PATH } });
  assert.strictEqual(r.status, 0);
  assert.match(r.stderr, /could not fetch hooks\/statusline\.js, continuing/);
  for (const f of ['CLAUDE.md', 'hooks/guard.js', 'hooks/session-context.js', 'hooks/prompt-check.js', 'settings.json'])
    assert.ok(fs.existsSync(path.join(home, '.claude', f)), f);
});

test('setup installs the status line script when downloads succeed', { skip: !bash }, () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'home-'));
  const bin = fs.mkdtempSync(path.join(os.tmpdir(), 'bin-'));
  fs.writeFileSync(path.join(bin, 'curl'), '#!/usr/bin/env bash\nout=""\nwhile [ $# -gt 0 ]; do [ "$1" = -o ] && { out="$2"; shift; }; shift; done\necho ok > "$out"\n', { mode: 0o755 });
  const r = spawnSync('bash', [path.join(__dirname, '..', 'cloud', 'setup.sh')], { encoding: 'utf8', env: { ...process.env, HOME: home, PATH: bin + path.delimiter + process.env.PATH } });
  assert.strictEqual(r.status, 0);
  assert.ok(fs.existsSync(path.join(home, '.claude', 'statusline.js')));
});
