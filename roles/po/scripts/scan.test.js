const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync, execFileSync } = require('node:child_process');
const { findSecrets, scanDir } = require('./scan.js');

const SCAN = path.join(__dirname, 'scan.js');
// Token-shaped strings are built at runtime so the repo never contains one.
const ghToken = () => 'gh' + 'p_' + 'a1B2c3D4e5'.repeat(3) + 'a1B2c3';
const awsKey = () => 'AK' + 'IA' + 'ABCDEFGH12345678';
const skKey = () => 's' + 'k-' + 'abcdefghij0123456789';
const skProj = () => 's' + 'k-proj-' + 'abcdefghij0123456789_-xyz';
const skAnt = () => 's' + 'k-ant-' + 'api03-abcdefghij0123456789';
const ghPat = () => 'github' + '_pat_' + 'abcdefghij0123456789ab';
const pw = () => 'pass' + 'word';
const pem = () => '-----BEGIN RSA ' + 'PRIVATE KEY-----';

function tmp() { return fs.mkdtempSync(path.join(os.tmpdir(), 'scan-')); }
function run(dir) { return spawnSync('node', [SCAN, dir], { encoding: 'utf8' }); }

test('findSecrets matches each secret kind with its line', () => {
  assert.strictEqual(ghToken().length, 40);
  const text = ['ok', `t=${ghToken()}`, `k ${awsKey()}`, skKey(), pem(), pw() + ' = hunter2xyz'].join('\n');
  const f = findSecrets(text);
  assert.deepStrictEqual(f.map((x) => x.line), [2, 3, 4, 5, 6]);
  assert.deepStrictEqual(f.map((x) => x.what), ['GitHub token', 'AWS access key', 'API key', 'private key', 'password assignment']);
});

test('findSecrets matches prefixed names, quoted keys and sk-proj/sk-ant/github_pat keys', () => {
  const lines = [
    'OPENAI_API_KEY=' + skProj(), 'DB_' + pw().toUpperCase() + '=hunter2xyz', 'db_' + pw() + ': hunter2xyz',
    'client_' + 'sec' + 'ret = "abcdefgh123"', '"' + pw() + '": "hunter2xyz"', skAnt(), ghPat(), skProj(),
  ];
  assert.deepStrictEqual(findSecrets(lines.join('\n')).map((x) => x.line), [1, 2, 3, 4, 5, 6, 7, 8]);
});

test('findSecrets ignores clean text and placeholder-style assignments', () => {
  assert.deepStrictEqual(findSecrets('const a = 1;\npassword = process.env.PW\npassword: $PW\nsk-short'), []);
});

test('scan.js lists a 51 MB file and a token file, exits 1; ignored files are skipped', () => {
  const dir = tmp();
  try {
    execFileSync('git', ['init', '-q'], { cwd: dir });
    fs.writeFileSync(path.join(dir, '.gitignore'), 'ignored/\n');
    fs.writeFileSync(path.join(dir, 'big.bin'), '');
    fs.truncateSync(path.join(dir, 'big.bin'), 51 * 1024 * 1024); // sparse, fast
    fs.writeFileSync(path.join(dir, 'notes.txt'), `line one\ntoken ${ghToken()}\n`);
    fs.mkdirSync(path.join(dir, 'ignored'));
    fs.writeFileSync(path.join(dir, 'ignored', 'leak.txt'), `${ghToken()}\n`);
    fs.writeFileSync(path.join(dir, 'ignored', 'huge.bin'), '');
    fs.truncateSync(path.join(dir, 'ignored', 'huge.bin'), 51 * 1024 * 1024);
    const r = run(dir);
    assert.strictEqual(r.status, 1);
    const lines = r.stdout.trim().split('\n');
    assert.strictEqual(lines.length, 2, r.stdout);
    assert.ok(lines.some((l) => l.startsWith('big.bin:') && l.includes('50 MB')));
    assert.ok(lines.some((l) => l.startsWith('notes.txt:2:')));
    assert.ok(!r.stdout.includes('ignored'));
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('scan.js on a clean folder prints nothing and exits 0', () => {
  const dir = tmp();
  try {
    fs.writeFileSync(path.join(dir, 'a.txt'), 'hello\n');
    const r = run(dir);
    assert.strictEqual(r.status, 0);
    assert.strictEqual(r.stdout, '');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('scanDir flags a non-ignored .env but not an ignored one or .env.example', () => {
  const dir = tmp();
  try {
    execFileSync('git', ['init', '-q'], { cwd: dir });
    fs.writeFileSync(path.join(dir, '.env'), 'A=1\n');
    fs.writeFileSync(path.join(dir, '.env.example'), 'A=\n');
    assert.deepStrictEqual(scanDir(dir).map((f) => f.file), ['.env']);
    fs.writeFileSync(path.join(dir, '.gitignore'), '.env\n');
    assert.deepStrictEqual(scanDir(dir), []);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('scanDir works without git by walking the folder', () => {
  const dir = tmp();
  try {
    fs.mkdirSync(path.join(dir, 'sub'));
    fs.writeFileSync(path.join(dir, 'sub', 'k.txt'), `${awsKey()}\n`);
    assert.deepStrictEqual(scanDir(dir).map((f) => `${f.file}:${f.line}`), ['sub/k.txt:1']);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('scanDir finds a secret and a 51 MB file committed once and removed later', () => {
  const dir = tmp();
  const git = (...a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { cwd: dir, stdio: 'ignore' });
  try {
    git('init', '-q');
    fs.writeFileSync(path.join(dir, 'old.txt'), `k ${awsKey()}\n`);
    fs.writeFileSync(path.join(dir, 'big.bin'), '');
    fs.truncateSync(path.join(dir, 'big.bin'), 51 * 1024 * 1024);
    git('add', '.'); git('commit', '-q', '-m', 'one');
    git('rm', '-q', 'old.txt', 'big.bin'); git('commit', '-q', '-m', 'two');
    const f = scanDir(dir).map((x) => `${x.file}|${x.what}`);
    assert.strictEqual(f.length, 2, f.join('\n'));
    assert.ok(f.some((x) => /^old\.txt@[0-9a-f]{7}\|AWS access key \(in git history\)/.test(x)), f.join('\n'));
    assert.ok(f.some((x) => /^big\.bin@[0-9a-f]{7}\|file over 50 MB in git history/.test(x)), f.join('\n'));
    const r = run(dir);
    assert.strictEqual(r.status, 1);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('scanDir reports a tracked secret once (tree), not again from its history blob', () => {
  const dir = tmp();
  const git = (...a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { cwd: dir, stdio: 'ignore' });
  try {
    git('init', '-q');
    fs.writeFileSync(path.join(dir, 'a.txt'), `k ${awsKey()}
`);
    git('add', '.'); git('commit', '-q', '-m', 'one');
    const f = scanDir(dir);
    assert.strictEqual(f.length, 1, JSON.stringify(f));
    assert.strictEqual(f[0].file, 'a.txt');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('scanDir reports the committed blob when the tracked file is edited or deleted unstaged', () => {
  for (const mutate of [(f) => fs.writeFileSync(f, 'clean\n'), (f) => fs.rmSync(f)]) {
    const dir = tmp();
    const git = (...a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { cwd: dir, stdio: 'ignore' });
    try {
      git('init', '-q');
      fs.writeFileSync(path.join(dir, 'a.txt'), `k ${awsKey()}\n`);
      git('add', '.'); git('commit', '-q', '-m', 'one');
      mutate(path.join(dir, 'a.txt'));
      const f = scanDir(dir);
      assert.ok(f.some((x) => /^a\.txt@[0-9a-f]{7}$/.test(x.file) && /history/.test(x.what)), JSON.stringify(f));
    } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  }
});

test('scanDir finds a secret in the last of several history blobs', () => {
  const dir = tmp();
  const git = (...a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { cwd: dir, stdio: 'ignore' });
  try {
    git('init', '-q');
    for (const [n, body] of [['a', 'one\n'], ['b', 'two two\n'], ['c', 'three\n'], ['d', `k ${awsKey()}\n`]]) fs.writeFileSync(path.join(dir, n + '.txt'), body);
    git('add', '.'); git('commit', '-q', '-m', 'one');
    git('rm', '-q', '-f', 'a.txt', 'b.txt', 'c.txt', 'd.txt'); git('commit', '-q', '-m', 'two');
    const f = scanDir(dir);
    assert.strictEqual(f.length, 1, JSON.stringify(f));
    assert.ok(f[0].file.startsWith('d.txt@') && f[0].line === 1, JSON.stringify(f));
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('scanDir on a clean repo with history is silent', () => {
  const dir = tmp();
  const git = (...a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { cwd: dir, stdio: 'ignore' });
  try {
    git('init', '-q');
    fs.writeFileSync(path.join(dir, 'a.txt'), 'hi\n');
    git('add', '.'); git('commit', '-q', '-m', 'one');
    assert.deepStrictEqual(scanDir(dir), []);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('scanDir reports the committed blob of an assume-unchanged or skip-worktree file that is edited or deleted', () => {
  const cases = [
    ['--assume-unchanged', (f) => fs.writeFileSync(f, 'clean\n')],
    ['--skip-worktree', (f) => fs.rmSync(f)],
  ];
  for (const [flag, mutate] of cases) {
    const dir = tmp();
    const git = (...a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { cwd: dir, stdio: 'ignore' });
    try {
      git('init', '-q');
      fs.writeFileSync(path.join(dir, 'a.txt'), `k ${awsKey()}\n`);
      git('add', '.'); git('commit', '-q', '-m', 'one');
      git('update-index', flag, 'a.txt');
      mutate(path.join(dir, 'a.txt'));
      const r = run(dir);
      assert.strictEqual(r.status, 1, flag + ' ' + r.stdout + r.stderr);
      assert.ok(/a\.txt@[0-9a-f]{7}/.test(r.stdout + r.stderr), flag + ' ' + r.stdout + r.stderr);
    } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  }
});
