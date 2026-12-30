const test = require('node:test');
const assert = require('node:assert');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { JUDGED, SYMPTOMS, NOTED, parseTaste, itemLog, rank, format, parseReviews, run } = require('./tasting.js');

function tree(files) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'kitchen-'));
  for (const [f, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(root, f)), { recursive: true });
    fs.writeFileSync(path.join(root, f), text);
  }
  return root;
}
const day = (n) => new Date(Date.UTC(2026, 0, n)).toISOString();
const log = (issue, fails = [], o = {}) => ({ issue, date: day(issue), tokens: { dev: 100 }, scores: Object.fromEntries([...['blocker', 'spec-gap', 'redundant-test'].map((s) => [s, { verdict: 'pass' }]), ...fails.map((s) => [s, { verdict: 'fail', role: 'dev', ids: ['int-0123456789ab'], reason: 'n' }])]), ...o });
const many = (from, to, fails) => Array.from({ length: to - from + 1 }, (_, i) => log(from + i, fails && fails(from + i)));

test('an item log collects tokens, rounds and one score per scorer', () => {
  const root = tree({ 'work/5/status.md': 'issue: #5   lane: M   branch: b\nlog:\n- 2026-01-01 dev round 1 dispatched\n- 2026-01-01 dev round 1 24K\n- 2026-01-01 dev round 2 10.5K OVER BUDGET\n- 2026-01-01 reviewer round 1 30K changes-requested\n- 2026-01-01 taster round 1 12K done\n- 2026-01-02 parked: needs an API key\n- 2026-01-02 user objected: 2b\n- 2026-01-02 bad noise-issue: #9 was a duplicate\n' });
  const v = parseTaste('- redundant-test fail tester int-aa, int-bb: test_b repeats test_a\n- spec-gap pass\n- bloat insufficient\n- made-up pass\n- unsafe fail\nchatter\n');
  assert.deepStrictEqual(v.map((x) => [x.scorer, x.verdict, x.ids.length]), [['redundant-test', 'fail', 2], ['spec-gap', 'pass', 0], ['bloat', 'insufficient', 0], ['unsafe', 'fail', 0]]);
  const l = itemLog(path.join(root, 'work/5'), 5, new Date(0), v.slice(0, 3));
  assert.deepStrictEqual([l.issue, l.lane, l.devRounds, l.tokens], [5, 'M', 2, { dev: 34.5, reviewer: 30, taster: 12 }]);
  assert.deepStrictEqual(Object.entries(l.scores).map(([s, x]) => `${s} ${x.verdict}`), ['redundant-test fail', 'spec-gap pass', 'bloat insufficient', 'blocker fail', 'rework fail', 'overspend fail',
    'escaped-bug pass', 'noise-issue fail', 'wrong-assumption fail']);
  assert.strictEqual(l.scores['redundant-test'].reason, 'test_b repeats test_a');
  assert.ok(!l.loop);
});

test('log checks the verdicts against the trace', () => {
  const root = tree({ 'work/5/status.md': '- 2026-01-01 dev round 1 9K\n', 'work/5/taste.md': '- bloat fail dev int-deadbeef: invented\n- spec-gap pass\n' });
  execFileSync('git', ['init', '-q', root]);
  assert.strictEqual(run(['log', root, '5']), 'logged #5: 9K tokens, failed: none');
  const { scores } = JSON.parse(fs.readFileSync(path.join(root, '.kitchen/log/5.json'), 'utf8'));
  assert.deepStrictEqual([scores.bloat.verdict, scores['spec-gap'].verdict], ['insufficient', 'pass']);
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

test('ranks by failures, then by pass rate; insufficient does not count; needs three failures', () => {
  const logs = many(1, 10, (n) => [...(n <= 3 ? ['redundant-test'] : []), ...(n <= 2 ? ['blocker'] : [])]);
  logs[9].scores['redundant-test'] = { verdict: 'insufficient' };
  const r = rank(logs, []);
  assert.deepStrictEqual(r.types.map((t) => [t.type, t.hits.length, t.judged]), [['redundant-test', 3, 9], ['blocker', 2, 10]]);
  assert.match(format(r), /^FIX redundant-test\nredundant-test: 3 of 9 failed, pass rate 67%, 1 insufficient\n[\s\S]*- #1 dev: n \[int-01234567\][\s\S]*<!-- kitchen-review \{"type":"redundant-test"/);
  assert.strictEqual(rank(many(1, 10, (n) => (n < 3 ? ['blocker'] : [])), []).state, 'NOTHING REPEATED');
});

test('symptoms are scored but never picked', () => {
  const r = rank(many(1, 10, (n) => ['rework', ...(n < 4 ? ['spec-gap'] : [])]), []);
  assert.deepStrictEqual([r.types[0].type, r.state, r.text], ['rework', 'FIX', 'spec-gap']);
  assert.strictEqual(rank(many(1, 10, () => ['rework']), []).state, 'NOTHING REPEATED');
});

const review = (o) => ({ number: 90, open: false, done: true, closedAt: day(11), items: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], type: 'blocker', ...o });

test('an open review blocks the next; a rejected one still covers its items', () => {
  assert.strictEqual(format(rank(many(1, 30), [review({ open: true, done: false })])), 'OPEN REVIEW #90');
  assert.strictEqual(rank(many(1, 15), [review({ done: false })]).text, '5/10');
});

test('a fix that did not help is proposed for undo, once', () => {
  const bad = many(1, 22, () => ['blocker']);
  const r = rank(bad, [review()]);
  assert.strictEqual(r.state, 'UNDO');
  assert.match(format(r), /last fix #90 blocker: failed 10\/10 → 11\/11, no better/);
  assert.notStrictEqual(rank(bad, [review({}), review({ number: 95, type: 'undo', undoes: 90, items: [], done: false })]).state, 'UNDO');
  const good = rank(many(1, 22, (n) => (n <= 11 ? ['blocker'] : [])), [review()]);
  assert.ok(good.lastFix.better && good.state === 'NOTHING REPEATED');
});

test('the loop pauses when it takes more than a tenth of the tokens', () => {
  const r = rank([...many(1, 10, () => ['blocker']), log(11, [], { loop: true, tokens: { dev: 200 } })], []);
  assert.strictEqual(r.state, 'PAUSED');
  assert.match(r.text, /17%/);
  assert.strictEqual(rank([...many(1, 10, () => ['blocker']), log(11, [], { loop: true })], []).state, 'FIX');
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

test('the scorers file asks a question for every scorer', () => {
  const guide = fs.readFileSync(path.join(__dirname, '../../../scorers.md'), 'utf8');
  for (const s of JUDGED) assert.ok(guide.includes(`| \`${s}\` |`), s);
  for (const s of [...SYMPTOMS, ...NOTED, 'blocker']) assert.ok(guide.includes(`\`${s}\``), s);
});
