const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { TYPES, SYMPTOMS, itemLog, rank, format, parseReviews, run } = require('./tasting.js');

function tree(files) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'kitchen-'));
  for (const [f, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(root, f)), { recursive: true });
    fs.writeFileSync(path.join(root, f), text);
  }
  return root;
}
const day = (n) => new Date(Date.UTC(2026, 0, n)).toISOString();
const log = (issue, friction = [], o = {}) => ({ issue, date: day(issue), tokens: { dev: 100 }, friction: friction.map(([type, cost = 'medium']) => ({ type, cost, role: 'dev', note: 'n' })), ...o });
const many = (from, to, friction) => Array.from({ length: to - from + 1 }, (_, i) => log(from + i, friction && friction(from + i)));

test('an item log collects tokens, rounds and friction from all records', () => {
  const root = tree({
    'work/5/status.md': 'issue: #5   lane: M   branch: b\nlog:\n- 2026-01-01 dev round 1 dispatched\n- 2026-01-01 dev round 1 24K\n- 2026-01-01 dev round 2 10.5K OVER BUDGET\n- 2026-01-01 reviewer round 1 30K changes-requested\n- 2026-01-02 parked: needs an API key\n- 2026-01-02 user objected: 2b\n- 2026-01-02 friction noise-issue (small): #9 was a duplicate\n',
    'work/5/implement.md': '# Implement\r\n## Friction\r\n- repeated-work (medium): ran the full suite 4 times\r\n- made-up (small): x\r\n## Out of scope\r\n- blocker (large): not friction\r\n',
    'work/5/review.md': '## Friction\n- redundant-test (small): test_b repeats test_a\n',
  });
  const l = itemLog(path.join(root, 'work/5'), 5, new Date(0));
  assert.deepStrictEqual([l.issue, l.lane, l.devRounds, l.tokens], [5, 'M', 2, { dev: 34.5, reviewer: 30 }]);
  assert.deepStrictEqual(l.friction.map((f) => `${f.role} ${f.type} ${f.cost}`), ['dev repeated-work medium', 'dev other small', 'reviewer redundant-test small',
    'sm noise-issue small', 'sm rework medium', 'sm blocker large', 'sm wrong-assumption medium', 'dev overspend small']);
  assert.ok(!l.loop);
});

test('sweep logs and removes finished items, keeps the current one, existing logs and other folders', () => {
  const root = tree({ 'work/5/issue.md': 'x', 'work/4/status.md': '- 2026-01-01 dev round 1 9K\n', 'work/3/issue.md': 'x', '.kitchen/log/3.json': '{"issue":3}', 'work/notes/a.md': 'x' });
  assert.strictEqual(run(['sweep', root, '5']), '2 swept');
  assert.deepStrictEqual(fs.readdirSync(path.join(root, 'work')).sort(), ['5', 'notes']);
  const l4 = JSON.parse(fs.readFileSync(path.join(root, '.kitchen/log/4.json'), 'utf8'));
  assert.ok(l4.backfill && l4.tokens.dev === 9);
  assert.strictEqual(fs.readFileSync(path.join(root, '.kitchen/log/3.json'), 'utf8'), '{"issue":3}');
  assert.strictEqual(run(['sweep', tree({}), '5']), '0 swept');
});

test('not due before ten finished items; swept old items do not count', () => {
  assert.strictEqual(format(rank(many(1, 9), [])), 'NOT DUE 9/10');
  assert.strictEqual(rank([...many(1, 9), log(10, [], { backfill: true })], []).state, 'NOT DUE');
});

test('ranks by cost over items, one entry per item, and needs three items', () => {
  const r = rank(many(1, 10, (n) => (n <= 3 ? [['redundant-test'], ['redundant-test', 'small']] : n <= 5 ? [['blocker', 'large']] : [])), []);
  assert.deepStrictEqual(r.types.map((t) => [t.type, t.score, t.hits.length]), [['blocker', 16, 2], ['redundant-test', 9, 3]]);
  assert.strictEqual(r.state, 'FIX');
  assert.strictEqual(r.top.type, 'redundant-test');
  assert.strictEqual(r.marker.items.length, 10);
  assert.match(format(r), /^FIX redundant-test\n[\s\S]*- #1 dev \(medium\): n[\s\S]*<!-- kitchen-review \{"type":"redundant-test"/);
  assert.strictEqual(rank(many(1, 10, (n) => (n < 3 ? [['blocker']] : [])), []).state, 'NOTHING REPEATED');
});

test('symptoms are counted but never picked', () => {
  const r = rank(many(1, 10, (n) => [['rework', 'large'], ...(n < 4 ? [['spec-gap', 'small']] : [])]), []);
  assert.deepStrictEqual([r.types[0].type, r.state, r.text], ['rework', 'FIX', 'spec-gap']);
  assert.strictEqual(rank(many(1, 10, () => [['rework']]), []).state, 'NOTHING REPEATED');
});

const review = (o) => ({ number: 90, open: false, done: true, closedAt: day(11), items: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], type: 'blocker', ...o });

test('an open review blocks the next; a rejected one still covers its items', () => {
  assert.strictEqual(format(rank(many(1, 30), [review({ open: true, done: false })])), 'OPEN REVIEW #90');
  assert.strictEqual(rank(many(1, 15), [review({ done: false })]).text, '5/10');
});

test('a fix that did not help is proposed for undo, once', () => {
  const bad = many(1, 22, () => [['blocker']]);
  const r = rank(bad, [review()]);
  assert.strictEqual(r.state, 'UNDO');
  assert.match(format(r), /last fix #90 blocker: 10\/10 → 11\/11 items, no better/);
  assert.notStrictEqual(rank(bad, [review({}), review({ number: 95, type: 'undo', undoes: 90, items: [], done: false })]).state, 'UNDO');
  const good = rank(many(1, 22, (n) => (n <= 11 ? [['blocker']] : [])), [review()]);
  assert.ok(good.lastFix.better && good.state === 'NOTHING REPEATED');
});

test('the loop pauses when it takes more than a tenth of the tokens', () => {
  const r = rank([...many(1, 10, () => [['blocker']]), log(11, [], { loop: true, tokens: { dev: 200 } })], []);
  assert.strictEqual(r.state, 'PAUSED');
  assert.match(r.text, /17%/);
  assert.strictEqual(rank([...many(1, 10, () => [['blocker']]), log(11, [], { loop: true })], []).state, 'FIX');
});

test('reviews are read from issue markers, PRs and unmarked issues ignored', () => {
  const body = 'x\n<!-- kitchen-review {"type":"blocker","items":[1,2]} -->';
  const r = parseReviews([{ number: 7, state: 'closed', state_reason: 'not_planned', closed_at: day(1), body }, { number: 8, state: 'open', body: null }, { number: 9, state: 'open', body, pull_request: {} }]);
  assert.deepStrictEqual(r.map((x) => [x.number, x.open, x.done, x.items.length]), [[7, false, false, 2]]);
});

test('rank reads the logs of a ref and the reviews of the repo', () => {
  const exec = (cmd, args) => {
    if (cmd === 'gh') return '[[]]';
    if (args.includes('ls-tree')) return '.kitchen/log/1.json\n.kitchen/log/2.json\n';
    return JSON.stringify(log(Number(args[3].match(/(\d+)\.json/)[1])));
  };
  assert.strictEqual(run(['rank', '.', 'origin/main', 'o/r'], exec), 'NOT DUE 2/10');
  for (const a of [[], ['log', '.'], ['rank', '.', 'main'], ['log', '.', 'x']]) assert.throws(() => run(a, exec), /usage/);
});

test('the friction guide lists the types the script knows', () => {
  const guide = fs.readFileSync(path.join(__dirname, '../../../friction.md'), 'utf8');
  for (const t of TYPES.filter((x) => !SYMPTOMS.includes(x))) assert.ok(guide.includes(`\`${t}\``), t);
});
