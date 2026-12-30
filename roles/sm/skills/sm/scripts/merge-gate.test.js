const test = require('node:test');
const assert = require('node:assert');
const { holds, parseConfig, ciState, run } = require('./merge-gate.js');

const f = (filename, added = 'x = 1', o = {}) => ({ filename, status: 'modified', changes: 1, patch: `@@ -1 +1 @@\n+${added}`, ...o });
const b64 = (s) => ({ content: Buffer.from(s).toString('base64') });
const green = { check_runs: [{ status: 'completed', conclusion: 'success' }] };
const red = { check_runs: [{ status: 'completed', conclusion: 'failure' }] };
const busy = { check_runs: [{ status: 'in_progress', conclusion: null }] };

// A fake GitHub: a repo that merges PR 7 for issue 5; tests override single answers.
function fake(o = {}) {
  const calls = [];
  const docs = {
    '.kitchen.json@base': '{"autoMerge": true, "hold": [{"name": "orders and risk limits", "paths": ["bot/risk.py", "bot/orders/"]}]}',
    'work/5/review.md@head': '# Review\nVERDICT: approve\n',
    'work/5/test.md@head': '# Test\nSTATUS: pass\n',
    ...o.docs,
  };
  const files = o.files || [f('bot/view.py')];
  const pull = {
    state: 'open', draft: false, mergeable: true, changed_files: files.length,
    head: { sha: 'head', ref: '5-view', repo: { full_name: 'o/r' } }, base: { ref: 'main', repo: { full_name: 'o/r' } }, ...o.pull,
  };
  let updates = 0;
  const headCi = [...(o.ci || [green])];
  const gh = (args) => {
    calls.push(args.join(' '));
    const p = args.find((a) => a.startsWith('repos/'));
    if (p.endsWith('/update-branch')) { updates++; return '{}'; }
    if (args.includes('PUT')) return JSON.stringify(o.merge || { merged: true, sha: 'merged1' });
    if (p === 'repos/o/r') return JSON.stringify({ default_branch: 'main' });
    if (p === 'repos/o/r/issues/5') return JSON.stringify({ labels: (o.labels || ['bug']).map((name) => ({ name })) });
    if (p === 'repos/o/r/commits/main') return JSON.stringify({ sha: 'base' });
    if (p === 'repos/o/r/pulls/7') return JSON.stringify({ ...pull, head: { ...pull.head, sha: pull.head.sha } });
    if (p.startsWith('repos/o/r/pulls/7/files')) return JSON.stringify([files]);
    if (p.includes('/commits/head/check-runs')) return JSON.stringify([headCi.length > 1 ? headCi.shift() : headCi[0]]);
    if (p.includes('/commits/base/check-runs')) return JSON.stringify([o.baseCi || green]);
    if (p.endsWith('/status')) return JSON.stringify({ state: 'pending', total_count: 0 });
    if (p.includes('/commits?path=')) return JSON.stringify([{ sha: o.reviewSha || 'head' }]);
    if (p.endsWith('/compare/base...old')) return JSON.stringify({ files: o.reviewed || files });
    if (p.endsWith('/compare/base...head')) return JSON.stringify({ behind_by: o.landed && updates < (o.needs || 1) ? 1 : 0, merge_base_commit: { sha: 'fork' } });
    if (p.endsWith('/compare/fork...base')) return JSON.stringify({ files: o.landed });
    const m = p.match(/contents\/(.+)\?ref=(.+)$/);
    if (m) {
      const text = docs[`${m[1]}@${m[2]}`];
      if (text == null) throw Object.assign(new Error('Command failed'), { stderr: 'gh: Not Found (HTTP 404)' });
      return JSON.stringify(b64(text));
    }
    throw new Error(`unexpected call ${args.join(' ')}`);
  };
  let t = 0;
  const go = (lane = 'M', ...rest) => run(['o/r', '7', '5', lane, ...rest], { gh, now: () => t, sleep: (ms) => { t += ms; } });
  return { go, calls, updates: () => updates, merged: () => calls.some((c) => c.includes('/merge ')) };
}
const held = (o, re, lane) => {
  const g = fake(o);
  assert.match(g.go(lane), re);
  assert.ok(!g.merged(), 'nothing merged');
};

test('a low-risk, reviewed, green PR is squash-merged at the checked sha', () => {
  const g = fake();
  assert.strictEqual(g.go(), 'MERGED merged1');
  const put = g.calls.find((c) => c.includes('/merge '));
  assert.match(put, /pulls\/7\/merge/);
  assert.match(put, /merge_method=squash/);
  assert.match(put, /sha=head/);
});

test('dry run never merges', () => {
  const g = fake();
  assert.strictEqual(g.go('M', '--dry-run'), 'WOULD MERGE head');
  assert.ok(!g.merged());
});

test('a repo without opt-in holds', () => {
  held({ docs: { '.kitchen.json@base': null } }, /^HOLD auto-merge is off/);
  held({ docs: { '.kitchen.json@base': '{"autoMerge": "yes"}' } }, /^HOLD auto-merge is off/);
  held({ docs: { '.kitchen.json@base': '{oops' } }, /^HOLD \.kitchen\.json is invalid/);
});

test('the config is read from the default branch, never from the PR', () => {
  held({ docs: { '.kitchen.json@base': '{"autoMerge": false}', '.kitchen.json@head': '{"autoMerge": true}' } }, /auto-merge is off/);
});

test('project-specific paths hold, by exact file and by folder', () => {
  held({ files: [f('bot/risk.py')] }, /HOLD orders and risk limits \(bot\/risk\.py\)/);
  held({ files: [f('bot/orders/market.py')] }, /orders and risk limits/);
  assert.strictEqual(fake({ files: [f('bot/risk.py.md')] }).go(), 'MERGED merged1');
});

for (const [name, o, re, lane] of [
  ['failed CI', { ci: [red] }, /CI failed/],
  ['red default branch', { baseCi: red }, /CI is red on main/],
  ['no review', { docs: { 'work/5/review.md@head': null } }, /no approving review/],
  ['review asks for changes', { docs: { 'work/5/review.md@head': 'VERDICT: changes-requested\n' } }, /no approving review/],
  ['the unfilled verdict template', { docs: { 'work/5/review.md@head': 'VERDICT: approve | changes-requested\n' } }, /no approving review/],
  ['code changed after the review', { reviewSha: 'old', reviewed: [f('bot/view.py', 'x = 2')] }, /changed after the review \(bot\/view\.py\)/],
  ['no passing test.md in lane M', { docs: { 'work/5/test.md@head': 'STATUS: fail\n' } }, /no passing test\.md/],
  ['a file dropped after the review', { reviewSha: 'old', reviewed: [f('bot/view.py'), f('bot/gone.py')] }, /changed after the review \(bot\/gone\.py\)/],
  ['a planned item run as lane S', { files: [f('bot/view.py'), f('work/5/plan.md')] }, /has a plan but was run as lane S/, 'S'],
  ['a large lane XS edit', { files: [f('bot/view.py', 'x', { changes: 11 })] }, /11 changed lines without a review/, 'XS'],
  ['a new feature', { labels: ['story', 'ready'] }, /^HOLD new feature$/],
  ['an unlabeled issue', { labels: [] }, /not labeled bug or chore/],
  ['another item\'s branch', { pull: { head: { sha: 'head', ref: '55-other', repo: { full_name: 'o/r' } } } }, /does not belong to #5/],
  ['a merge conflict', { pull: { mergeable: false } }, /merge conflict/],
  ['a draft', { pull: { draft: true } }, /draft/],
  ['a fork', { pull: { head: { sha: 'head', ref: '5-view', repo: { full_name: 'x/r' } } } }, /fork/],
  ['another base branch', { pull: { base: { ref: 'dev', repo: { full_name: 'o/r' } } } }, /targets dev/],
  ['a closed PR', { pull: { state: 'closed', merged: true } }, /already merged/],
  ['a truncated file list', { pull: { changed_files: 9 } }, /too many files/],
]) test(`holds: ${name}`, () => held(o, re, lane));

test('record files may follow the review', () => {
  assert.strictEqual(fake({ reviewSha: 'old', reviewed: [f('bot/view.py')], files: [f('bot/view.py'), f('.kitchen/log/5.json'), f('work/5/status.md'), f('work/4/plan.md')] }).go(), 'MERGED merged1');
});

test('a review survives moved lines, not edited ones', () => {
  const at = (n, line = 'x = 1') => f('bot/view.py', '', { patch: `@@ -${n} +${n} @@\n context ${n}\n+${line}` });
  assert.strictEqual(fake({ reviewSha: 'old', reviewed: [at(1)], files: [at(90)] }).go(), 'MERGED merged1');
  held({ reviewSha: 'old', reviewed: [at(1)], files: [at(1, 'x = 3')] }, /changed after the review/);
  held({ reviewSha: 'old', reviewed: Array.from({ length: 300 }, (_, i) => f(`m${i}.py`)) }, /too many files to compare/);
});

test('code landed on the default branch: the PR is updated once and merged after a fresh CI run', () => {
  const g = fake({ landed: [f('bot/other.py')] });
  assert.strictEqual(g.go(), 'MERGED merged1');
  assert.strictEqual(g.updates(), 1);
  assert.match(g.calls.find((c) => c.includes('update-branch')), /expected_head_sha=head/);
});

test('docs or work records landing on the default branch need no update', () => {
  const g = fake({ landed: [f('README.md'), f('work/9/plan.md')] });
  assert.strictEqual(g.go(), 'MERGED merged1');
  assert.strictEqual(g.updates(), 0);
});

test('a branch that never catches up is not merged, and a held PR is not updated', () => {
  const g = fake({ landed: [f('bot/other.py')], needs: 99 });
  assert.match(g.go(), /^PENDING main has moved/);
  assert.ok(!g.merged());
  assert.strictEqual(fake({ landed: [f('bot/other.py')] }).go('M', '--dry-run'), 'WOULD UPDATE main has moved (bot/other.py)');
  const h = fake({ landed: [f('bot/other.py')], files: [f('package.json')] });
  assert.match(h.go(), /^HOLD dependencies/);
  assert.strictEqual(h.updates(), 0);
});

test('liveProof: lanes M and L need proof from the running app, or a stated reason why not', () => {
  const o = (live) => ({ docs: { '.kitchen.json@base': '{"autoMerge": true, "liveProof": true}', 'work/5/test.md@head': `STATUS: pass\n${live}\n` } });
  assert.strictEqual(fake(o('LIVE: pass')).go(), 'MERGED merged1');
  assert.strictEqual(fake(o('LIVE: n/a only a test changed')).go(), 'MERGED merged1');
  for (const bad of ['', 'LIVE: fail', 'LIVE: n/a', 'LIVE: pass | fail | n/a <reason>']) held(o(bad), /no proof from the running app/);
});

test('lanes S and XS need no plan or test.md', () => {
  const docs = { 'work/5/test.md@head': null };
  assert.strictEqual(fake({ docs }).go('S'), 'MERGED merged1');
  assert.strictEqual(fake({ docs: { ...docs, 'work/5/review.md@head': null } }).go('XS'), 'MERGED merged1');
});

test('waits for CI, then merges', () => {
  assert.strictEqual(fake({ ci: [busy, busy, green] }).go(), 'MERGED merged1');
});

test('CI that never finishes or never starts ends as PENDING, not merged', () => {
  for (const ci of [busy, { check_runs: [] }]) {
    const g = fake({ ci: [ci] });
    assert.match(g.go(), /^PENDING /);
    assert.ok(!g.merged());
  }
});

test('a GitHub error or a refused merge throws', () => {
  assert.throws(() => fake({ merge: { merged: false, message: 'moved' } }).go(), /merge refused: moved/);
  assert.throws(() => run(['o/r', '7', '5', 'M'], { gh: () => { throw new Error('HTTP 500'); } }), /HTTP 500/);
});

test('bad arguments throw', () => {
  for (const a of [[], ['o/r', '7', '5'], ['o/r', '7', '5', 'Q'], ['or', '7', '5', 'S'], ['o/r', 'x', '5', 'S']]) assert.throws(() => run(a, { gh: () => '{}' }), /usage/);
});

test('held categories by path', () => {
  const cases = {
    'auth, security or secrets': ['src/auth/index.ts', 'app/LoginForm.tsx', '.env.example', 'lib/user_permissions.py'],
    'database migration or data deletion': ['db/migrations/001_init.py', 'schema/users.sql', 'prisma/schema.prisma'],
    dependencies: ['package.json', 'web/package-lock.json', 'requirements.lock', 'requirements-dev.txt', 'pyproject.toml', 'pom.xml', 'go.sum'],
    'CI or kitchen rules': ['.github/workflows/ci.yml', 'CLAUDE.md', '.claude/settings.json', '.kitchen.json', 'roles/dev/agent.md', 'hooks/guard.js'],
  };
  for (const [reason, paths] of Object.entries(cases)) for (const p of paths) assert.deepStrictEqual(holds([f(p)]), [`${reason} (${p})`], p);
});

test('held categories by changed code, added or removed', () => {
  assert.match(holds([f('a.py', 'API_KEY = read()')])[0], /auth, security/);
  assert.match(holds([f('a.py', 'cur.execute("DELETE FROM trades")')])[0], /data deletion/);
  assert.match(holds([f('a.py', '', { patch: '@@\n-    shutil.rmtree(tmp)' })])[0], /data deletion/);
  assert.match(holds([f('a.js', 'fs.rmSync(dir)')])[0], /data deletion/);
});

test('ordinary changes, docs, tests and work records are not held', () => {
  for (const x of [f('cryptobot/live.py'), f('docs/security.md', 'never commit a secret'), f('tests/test_a.py', 'os.remove(p)'), f('work/5/design.md', 'DROP TABLE'), f('src/author.py')]) {
    assert.deepStrictEqual(holds([x]), [], x.filename);
  }
});

test('context lines do not count, only changed ones', () => {
  assert.deepStrictEqual(holds([f('a.py', '', { patch: '@@\n     password = x\n+y = 1' })]), []);
});

test('renaming a held file away is held; a missing diff is held', () => {
  assert.match(holds([f('x.py', 'y', { status: 'renamed', previous_filename: '.github/x.py' })])[0], /CI or kitchen/);
  assert.match(holds([f('big.py', '', { patch: undefined, changes: 9000 })])[0], /no diff/);
  assert.deepStrictEqual(holds([f('b.py', '', { patch: undefined, changes: 0, status: 'renamed', previous_filename: 'a.py' })]), []);
  assert.deepStrictEqual(holds([f('pkg/__init__.py', '', { patch: undefined, changes: 0, status: 'added' })]), []);
  assert.match(holds([f('lib/tool.jar', '', { patch: undefined, changes: 0 })])[0], /no diff/);
});

test('config: wildcards and malformed hold entries are rejected', () => {
  for (const hold of ['x', [{ name: 'a' }], [{ name: 'a', paths: ['src/*.py'] }], [{ name: 'a', paths: [] }]]) {
    assert.throws(() => parseConfig(JSON.stringify({ autoMerge: true, hold })), /hold/);
  }
});

test('ciState', () => {
  const none = { state: 'pending', total_count: 0 };
  assert.strictEqual(ciState([], none), 'none');
  assert.strictEqual(ciState([{ status: 'completed', conclusion: 'skipped' }], none), 'none');
  assert.strictEqual(ciState(green.check_runs, none), 'pass');
  assert.strictEqual(ciState(green.check_runs, { state: 'failure', total_count: 1 }), 'fail');
  assert.strictEqual(ciState([...green.check_runs, ...busy.check_runs], none), 'pending');
  assert.strictEqual(ciState([{ status: 'completed', conclusion: 'cancelled' }], none), 'fail');
});

const textOnly = [f('skills/brief/SKILL.md'), f('tests/a.test.js'), f('work/5/plan.md')];

test('lane T: text and tests with a plan and a review merge without test.md', () => {
  const g = fake({ files: textOnly, labels: ['chore'], docs: { 'work/5/test.md@head': null } });
  assert.strictEqual(g.go('T'), 'MERGED merged1');
});

test('holds: lane T that changes more than text, naming the file', () => {
  held({ files: [...textOnly, f('bot/view.py')] }, /^HOLD lane T changes more than text \(bot\/view\.py\)$/, 'T');
  held({ files: [f('docs/a.md', 'x', { status: 'renamed', previous_filename: 'bot/view.py' })] }, /lane T changes more than text \(bot\/view\.py\)/, 'T');
});
