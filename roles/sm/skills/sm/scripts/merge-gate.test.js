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
    '.factory.json@base': '{"autoMerge": true, "hold": [{"name": "orders and risk limits", "paths": ["bot/risk.py", "bot/orders/"]}]}',
    'work/5/review.md@head': '# Review\nVERDICT: approve\n',
    'work/5/test.md@head': '# Test\nSTATUS: pass\n',
    'work/5/status.md@head': 'log:\n- 2026-01-01 plan approved by user\n',
    ...o.docs,
  };
  const files = o.files || [f('bot/view.py')];
  const pull = {
    state: 'open', draft: false, mergeable: true, changed_files: files.length,
    head: { sha: 'head', repo: { full_name: 'o/r' } }, base: { ref: 'main', repo: { full_name: 'o/r' } }, ...o.pull,
  };
  const headCi = [...(o.ci || [green])];
  const gh = (args) => {
    calls.push(args.join(' '));
    const p = args.find((a) => a.startsWith('repos/'));
    if (args.includes('PUT')) return JSON.stringify(o.merge || { merged: true, sha: 'merged1' });
    if (p === 'repos/o/r') return JSON.stringify({ default_branch: 'main' });
    if (p === 'repos/o/r/commits/main') return JSON.stringify({ sha: 'base' });
    if (p === 'repos/o/r/pulls/7') return JSON.stringify(pull);
    if (p.startsWith('repos/o/r/pulls/7/files')) return JSON.stringify([files]);
    if (p.includes('/commits/head/check-runs')) return JSON.stringify([headCi.length > 1 ? headCi.shift() : headCi[0]]);
    if (p.includes('/commits/base/check-runs')) return JSON.stringify([o.baseCi || green]);
    if (p.endsWith('/status')) return JSON.stringify({ state: 'pending', total_count: 0 });
    if (p.includes('/commits?path=')) return JSON.stringify([{ sha: o.reviewSha || 'head' }]);
    if (p.includes('/compare/')) return JSON.stringify({ files: o.after || [] });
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
  return { go, calls, merged: () => calls.some((c) => c.includes('PUT')) };
}
const held = (o, re, lane) => {
  const g = fake(o);
  assert.match(g.go(lane), re);
  assert.ok(!g.merged(), 'nothing merged');
};

test('a low-risk, reviewed, green PR is squash-merged at the checked sha', () => {
  const g = fake();
  assert.strictEqual(g.go(), 'MERGED merged1');
  const put = g.calls.find((c) => c.includes('PUT'));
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
  held({ docs: { '.factory.json@base': null } }, /^HOLD auto-merge is off/);
  held({ docs: { '.factory.json@base': '{"autoMerge": "yes"}' } }, /^HOLD auto-merge is off/);
  held({ docs: { '.factory.json@base': '{oops' } }, /^HOLD \.factory\.json is invalid/);
});

test('the config is read from the default branch, never from the PR', () => {
  held({ docs: { '.factory.json@base': '{"autoMerge": false}', '.factory.json@head': '{"autoMerge": true}' } }, /auto-merge is off/);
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
  ['code changed after the review', { reviewSha: 'old', after: [f('bot/view.py')] }, /changed after the review \(bot\/view\.py\)/],
  ['no passing test.md in lane M', { docs: { 'work/5/test.md@head': 'STATUS: fail\n' } }, /no passing test\.md/],
  ['no plan approval in lane L', { docs: { 'work/5/status.md@head': 'log:\n' } }, /no plan approval/, 'L'],
  ['a planned item run as lane S', { files: [f('bot/view.py'), f('work/5/plan.md')] }, /has a plan but was run as lane S/, 'S'],
  ['a large lane XS edit', { files: [f('bot/view.py', 'x', { changes: 11 })] }, /11 changed lines without a review/, 'XS'],
  ['a merge conflict', { pull: { mergeable: false } }, /merge conflict/],
  ['a draft', { pull: { draft: true } }, /draft/],
  ['a fork', { pull: { head: { sha: 'head', repo: { full_name: 'x/r' } } } }, /fork/],
  ['another base branch', { pull: { base: { ref: 'dev', repo: { full_name: 'o/r' } } } }, /targets dev/],
  ['a closed PR', { pull: { state: 'closed', merged: true } }, /already merged/],
  ['a truncated file list', { pull: { changed_files: 9 } }, /too many files/],
]) test(`holds: ${name}`, () => held(o, re, lane));

test('knowledge and record files may follow the review', () => {
  assert.strictEqual(fake({ reviewSha: 'old', after: [f('CONTEXT.md'), f('work/5/status.md')] }).go(), 'MERGED merged1');
});

test('files that came in by merging the default branch do not count as unreviewed', () => {
  assert.strictEqual(fake({ reviewSha: 'old', after: [f('bot/other.py')] }).go(), 'MERGED merged1');
  held({ reviewSha: 'old', after: Array.from({ length: 300 }, (_, i) => f(`m${i}.py`)) }, /too many changes after the review/);
});

test('lanes S and XS need no plan or test.md', () => {
  const docs = { 'work/5/test.md@head': null, 'work/5/status.md@head': null };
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
    'CI or factory rules': ['.github/workflows/ci.yml', 'CLAUDE.md', '.claude/settings.json', '.factory.json', 'roles/dev/agent.md', 'hooks/guard.js'],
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
  assert.match(holds([f('x.py', 'y', { status: 'renamed', previous_filename: '.github/x.py' })])[0], /CI or factory/);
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
