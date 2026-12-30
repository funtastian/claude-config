const test = require('node:test');
const assert = require('node:assert');
const { classify, comment, run } = require('./pr-triage.js');

const f = (filename, changes = 1) => ({ filename, status: 'modified', changes, patch: '@@\n+x = 1' });
const pr = (o = {}) => ({ number: 7, title: 'T', state: 'open', draft: false, mergeable: true, changed_files: 1, labels: [],
  head: { sha: 'h', ref: '5-x', repo: { full_name: 'o/r' } }, base: { repo: { full_name: 'o/r' } }, ...o });
const on = { autoMerge: true, hold: [] };
const next = (o) => { const t = classify({ pr: pr(), files: [f('a.py')], ci: 'pass', issueLabels: [{ name: 'bug' }], config: on, ...o }); return `${t.next} ${t.risk}`; };

test('states', () => {
  assert.strictEqual(next({}), 'auto-merge low');
  assert.strictEqual(next({ config: { autoMerge: false, hold: [] } }), 'needs-you low');
  assert.strictEqual(next({ files: [f('package.json')] }), 'needs-you high');
  assert.strictEqual(next({ config: { autoMerge: true, hold: [{ name: 'risk', paths: ['a.py'] }] } }), 'needs-you high');
  assert.strictEqual(next({ issueLabels: [{ name: 'story' }] }), 'needs-you high');
  assert.strictEqual(next({ issueLabels: null }), 'needs-you high');
  assert.strictEqual(next({ ci: 'fail' }), 'needs-fix low');
  assert.strictEqual(next({ files: [f('package.json')], pr: pr({ mergeable: false }) }), 'needs-fix high');
  assert.strictEqual(next({ ci: 'pending' }), 'waiting low');
  assert.strictEqual(next({ pr: pr({ draft: true }) }), 'waiting low');
  assert.strictEqual(next({ pr: pr({ head: { sha: 'h', ref: '5-x', repo: { full_name: 'x/r' } } }) }), 'needs-you high');
  assert.strictEqual(next({ pr: pr({ changed_files: 5000 }) }), 'needs-you high');
});

function fake(prs, comments = []) {
  const writes = [];
  const gh = (args) => {
    const p = args.find((a) => a.startsWith('repos/'));
    if (args.includes('-f') || args.includes('DELETE')) { writes.push(args.join(' ')); return '{}'; }
    if (p === 'repos/o/r') return '{"default_branch":"main"}';
    if (p === 'repos/o/r/issues/5') return '{"labels":[{"name":"bug"}]}';
    if (p.includes('/contents/')) return JSON.stringify({ content: Buffer.from('{"autoMerge": true}').toString('base64') });
    if (p.startsWith('repos/o/r/pulls?')) return JSON.stringify([prs.map(({ number }) => ({ number }))]);
    const n = Number((p.match(/(?:pulls|issues)\/(\d+)/) || [])[1]);
    const one = prs.find((x) => x.number === n);
    if (/\/pulls\/\d+$/.test(p)) return JSON.stringify(one);
    if (p.includes('/files')) return JSON.stringify([one.files]);
    if (p.includes('/check-runs')) return '[{"check_runs":[{"status":"completed","conclusion":"success"}]}]';
    if (p.endsWith('/status')) return '{"state":"pending","total_count":0}';
    if (p.includes('/comments')) return JSON.stringify([comments]);
    throw new Error(`unexpected ${args.join(' ')}`);
  };
  return { gh, writes };
}

test('all open PRs: the ones for the user come first, labels and one comment are set', () => {
  const g = fake([{ ...pr(), files: [f('a.py')] }, { ...pr({ number: 8, title: 'Deps', labels: [{ name: 'ready-for-agent' }] }), files: [f('package.json')] }]);
  const out = run(['o/r'], g.gh).split('\n');
  assert.match(out[0], /^needs-you #8 high risk, 1 lines — Deps \| dependencies/);
  assert.match(out[1], /^auto-merge #7 low risk/);
  assert.ok(g.writes.some((w) => w.includes('DELETE') && w.includes('issues/8/labels/ready-for-agent')));
  assert.ok(g.writes.some((w) => w.includes('issues/8/labels -f labels[]=ready-for-human')));
  assert.strictEqual(g.writes.filter((w) => w.includes('/comments')).length, 2);
});

test('the comment is updated in place, and left alone when nothing changed', () => {
  const p = { ...pr({ labels: [{ name: 'ready-for-agent' }] }), files: [f('a.py')] };
  const same = comment(classify({ pr: p, files: p.files, ci: 'pass', issueLabels: [{ name: 'bug' }], config: on }));
  assert.deepStrictEqual((() => { const g = fake([p], [{ id: 3, body: `${same}\n\n---\n_footer_`, author_association: 'OWNER' }]); run(['o/r', '7'], g.gh); return g.writes; })(), []);
  const g = fake([p], [{ id: 2, body: same, author_association: 'NONE' }, { id: 3, body: 'old <!-- roles:triage -->', author_association: 'OWNER' }]);
  run(['o/r', '7'], g.gh);
  assert.strictEqual(g.writes.length, 1);
  assert.match(g.writes[0], /PATCH repos\/o\/r\/issues\/comments\/3 /);
});

test('a PR from a fork is labeled but gets no comment; dry run writes nothing', () => {
  const p = { ...pr({ head: { sha: 'h', ref: '5-x', repo: { full_name: 'x/r' } } }), files: [f('a.py')] };
  const g = fake([p]);
  run(['o/r'], g.gh);
  assert.ok(g.writes.length === 1 && g.writes[0].includes('ready-for-human'));
  const d = fake([p]);
  run(['o/r', '--dry-run'], d.gh);
  assert.deepStrictEqual(d.writes, []);
});

test('a state only the user sets is left alone', () => {
  for (const name of ['needs-info', 'wontfix']) {
    const g = fake([{ ...pr({ labels: [{ name }] }), files: [f('a.py')] }]);
    assert.match(run(['o/r'], g.gh), /^auto-merge #7/);
    assert.deepStrictEqual(g.writes, []);
  }
});

test('a PR whose CI is running needs triage; a broken one goes to an agent', () => {
  const label = (o) => { const g = fake([{ ...pr(o), files: [f('a.py')] }]); run(['o/r'], g.gh); return g.writes.find((w) => w.includes('labels[]=')).split('labels[]=')[1]; };
  assert.strictEqual(label({ draft: true }), 'needs-triage');
  assert.strictEqual(label({ mergeable: false }), 'ready-for-agent');
});

test('no open PRs, bad arguments', () => {
  assert.strictEqual(run(['o/r'], fake([]).gh), 'NO OPEN PRS');
  assert.throws(() => run(['o/r', 'x'], () => '{}'), /usage/);
  assert.throws(() => run([], () => '{}'), /usage/);
});
