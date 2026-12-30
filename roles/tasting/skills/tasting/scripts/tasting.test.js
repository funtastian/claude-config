const test = require('node:test');
const assert = require('node:assert');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const store = require('./store.js');
const { SYMPTOMS, NOTED, JUDGED, kilo, parseTaste, check, itemLog, sweep, rank, format, run } = require('./tasting.js');

const sh = (cmd, args) => execFileSync(cmd, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
const write = (root, files) => { for (const [f, t] of Object.entries(files)) store.put(path.join(root, f), t); return root; };
const tree = (files) => write(fs.mkdtempSync(path.join(os.tmpdir(), 'kitchen-')), files);
const day = (n) => new Date(Date.UTC(2026, 0, n)).toISOString();

test('an item log collects tokens and rounds, and scores what the script can see', () => {
  const root = tree({ 'work/5/status.md': 'issue: #5   lane: M   branch: b   base: abc\nrepo: o/r   mode: attended\nlog:\n- 2026-01-01 dev round 1 dispatched at x\n- 2026-01-01 dev round 1 24K done\n- 2026-01-01 dev round 2 10.5K done OVER BUDGET\n- 2026-01-01 reviewer round 1 30K changes-requested\n- 2026-01-01 parked: red?\n- 2026-01-01 user objected: no\n- 2026-01-01 bad noise-issue: #9 dup\n' });
  const l = itemLog(path.join(root, 'work/5'), 5, new Date(0));
  assert.deepStrictEqual(l.log, { issue: 5, date: day(-0 + 1).replace('2026', '1970'), lane: 'M', devRounds: 2, tokens: { dev: 34.5, reviewer: 30 }, overBudget: ['dev round 2'] });
  assert.deepStrictEqual([l.repo, l.base], ['o/r', 'abc']);
  assert.deepStrictEqual(Object.entries(l.scores).map(([s, x]) => `${s} ${x.verdict}`), ['blocker fail', 'rework fail', 'overspend fail', 'escaped-bug pass', 'noise-issue fail', 'wrong-assumption fail']);
  assert.deepStrictEqual([kilo('61727'), kilo('61.7')], [61.7, 61.7]);
});

test('sweep logs and removes finished items, keeps the current one, existing logs and other folders', () => {
  const root = tree({ 'work/5/issue.md': 'x', 'work/4/status.md': '- 2026-01-01 dev round 1 9K\n', 'work/3/issue.md': 'x', '.kitchen/log/3.json': '{"issue":3}', 'work/notes/a.md': 'x' });
  sweep(root, '5');
  assert.deepStrictEqual(fs.readdirSync(path.join(root, 'work')).sort(), ['5', 'notes']);
  const l4 = JSON.parse(fs.readFileSync(path.join(root, '.kitchen/log/4.json'), 'utf8'));
  assert.ok(l4.backfill && l4.tokens.dev === 9 && !l4.scores);
  assert.strictEqual(fs.readFileSync(path.join(root, '.kitchen/log/3.json'), 'utf8'), '{"issue":3}');
  sweep(tree({}), '5');
});

test('verdicts: a fail must point at real entries, an unanswered scorer is insufficient', () => {
  const s = check(parseTaste('- bloat fail dev int-aaaaaaaa: long\n- unsafe fail dev int-aaaaaaaa,int-deadbeef: x\n- spec-gap pass\n- regression fail\n- made-up pass\nchatter\n'), '## dev round 1\n[int-aaaaaaaa] Bash: ls\nquoted [int-deadbeef]');
  assert.deepStrictEqual(Object.keys(s), JUDGED);
  assert.deepStrictEqual(['bloat', 'unsafe', 'spec-gap', 'regression', 'flaky-check'].map((x) => s[x].verdict), ['fail', 'insufficient', 'pass', 'insufficient', 'insufficient']);
  assert.deepStrictEqual([s.bloat.ids, s.bloat.role], [['int-aaaaaaaa'], 'dev']);
});

const PLUGIN = `${store.OWNER}/claude-config`;
const item = (n, fails = [], o = {}) => ({ key: `r#${n}`, repo: 'o/r', dir: `/h/tasting/r/${n}`, date: day(n), tokens: { dev: 200 }, judge: 20, judged: true,
  scores: Object.fromEntries([...['blocker', 'spec-gap', 'redundant-test'].map((s) => [s, { verdict: 'pass' }]), ...fails.map((s) => [s, { verdict: 'fail', role: 'dev', ids: ['int-01234567'], reason: 'why' }])]), ...o });
const many = (from, to, fails = () => []) => Array.from({ length: to - from + 1 }, (_, i) => item(from + i, fails(from + i)));
const keys = (from, to) => many(from, to).map((i) => i.key);
const fix = (o) => ({ type: 'spec-gap', repo: PLUGIN, pr: 90, sha: 'abc', items: keys(1, 10), tokens: 50, date: day(11), open: false, mergedAt: day(11), ...o });

test('a fix is due after ten judged items; it takes the scorer with the most fails, at least three', () => {
  assert.strictEqual(format(rank([...many(1, 9), item(10, [], { judged: false })], [])).split('\n')[0], 'NOT DUE 9/10');
  const items = many(1, 10, (n) => [...(n <= 3 ? ['redundant-test'] : []), ...(n <= 2 ? ['blocker'] : []), 'rework']);
  items[9].scores['redundant-test'] = { verdict: 'insufficient' };
  const r = rank(items, []);
  assert.deepStrictEqual(r.types.map((t) => [t.type, t.hits.length, t.judged]), [['rework', 10, 10], ['redundant-test', 3, 9], ['blocker', 2, 10]]);
  assert.match(format(r), /^FIX redundant-test\nbudget 244K [^\n]*\nplugin \S+\nneeded 3\n- \/h\/tasting\/r\/1 dev: why \[int-01234567\]\n[\s\S]*redundant-test: 3 of 9 failed, pass rate 67%, 1 insufficient\n[\s\S]*fixes took 0% of the tokens, judging 9%$/);
  assert.deepStrictEqual([r.next.type, r.next.items], ['redundant-test', keys(1, 10)]);
  assert.strictEqual(rank(many(1, 10, (n) => (n < 3 ? ['blocker'] : ['rework'])), []).state, 'NOTHING REPEATED');
  assert.deepStrictEqual(SYMPTOMS, ['rework', 'overspend']); assert.strictEqual(NOTED.length, 2);
});

test('serious scorers go first, after two fails', () => {
  const failing = (o) => rank(many(1, 10, (n) => Object.keys(o).filter((s) => n <= o[s])), []);
  for (const s of ['unsafe', 'regression', 'escaped-bug']) assert.match(format(failing({ bloat: 6, [s]: 2 })), new RegExp(`^FIX ${s}\\n[^]*\\nneeded 2\\n- `));
  assert.strictEqual(failing({ unsafe: 2, regression: 3, bloat: 6 }).text, 'regression', 'most fails among the serious ones');
  assert.strictEqual(failing({ unsafe: 1, bloat: 3 }).text, 'bloat');
  assert.strictEqual(failing({ unsafe: 1, bloat: 2 }).state, 'NOTHING REPEATED');
  assert.strictEqual(rank(many(1, 9, () => ['unsafe']), []).state, 'NOT DUE');
});

test('one fix at a time; a rejected one still covers its items', () => {
  assert.strictEqual(format(rank(many(1, 30), [fix({ open: true, mergedAt: null })])).split('\n')[0], `OPEN FIX ${PLUGIN}#90`);
  assert.strictEqual(rank(many(1, 15), [fix({ mergedAt: null })]).text, '5/10');
});

test('ten items later the pass rates decide: better stays, no better is proposed for undo, once', () => {
  const bad = many(1, 22, () => ['spec-gap']);
  assert.strictEqual(rank(bad.slice(0, 20), [fix()]).state, 'NOT DUE', 'nine items after the merge are too few');
  const r = rank(bad, [fix()]);
  assert.strictEqual(format(r).split('\n')[0], `UNDO ${PLUGIN}#90`);
  assert.match(format(r), /spec-gap: pass rate 0% → 0% \(10 and 11 items\), no better/);
  assert.deepStrictEqual([r.next.type, r.next.undoes, r.next.sha], ['undo', 90, 'abc']);
  assert.strictEqual(rank(bad, [fix(), fix({ type: 'undo', undoes: 90, pr: 95, items: [], tokens: 0 })]).state, 'FIX');
  const good = rank(many(1, 22, (n) => (n <= 10 ? ['spec-gap'] : [])), [fix()]);
  assert.ok(/better$/.test(good.lastFix) && !/no better/.test(good.lastFix) && good.state === 'NOTHING REPEATED');
  assert.strictEqual(rank(bad, [fix({ repo: 'o/other' })]).lastFix, undefined, 'a fix in one project is measured there');
});

test('fixes stay under a tenth of all tokens', () => {
  const items = many(1, 25, () => ['spec-gap']);
  const r = rank(items, [fix({ tokens: 600, type: 'bloat', repo: 'o/other' })]);
  assert.strictEqual(r.state, 'PAUSED');
  assert.match(format(r), /leaves 11K[\s\S]*fixes took 10% of the tokens/);
  assert.strictEqual(rank(items, [fix({ tokens: 100, type: 'bloat', repo: 'o/other' })]).state, 'FIX');
});

// A host folder with real repos, and a fake GitHub that only knows what the tasting may ask for.
function world({ homePrivate = true } = {}) {
  const host = fs.mkdtempSync(path.join(os.tmpdir(), 'host-'));
  const user = ['-c', 'user.name=T', '-c', 'user.email=t@example.com'];
  const repo = (name, files) => {
    const work = tree(files);
    sh('git', ['init', '-q', '-b', 'main', work]); sh('git', ['-C', work, 'add', '-A']); sh('git', ['-C', work, ...user, 'commit', '-q', '-m', 'init']);
    sh('git', ['clone', '-q', '--bare', work, path.join(host, name)]);
    return work;
  };
  repo(store.HOME, { 'IDEAS.md': 'x\n' });
  const plugin = repo(PLUGIN, { 'roles/.claude-plugin/plugin.json': '{ "version": "1.0.0" }\n', 'roles/dev/agent.md': 'Run the tests before you finish the work.\n', 'lint.js': '1\n' });
  const show = (name, ref) => sh('git', ['-C', path.join(host, name), 'show', ref]);
  const calls = [], prs = {};
  const gh = (p, ...a) => {
    calls.push(p);
    const field = (k) => (a.find((x) => x.startsWith(`${k}=`)) || '').slice(k.length + 1);
    if (p === `repos/${store.HOME}`) return { private: homePrivate };
    if (p === `repos/${PLUGIN}`) return { private: false };
    if (p === `repos/${PLUGIN}/pulls`) { prs[7] = { number: 7, html_url: 'http://pr/7', state: 'open', merged_at: null, head: field('head'), body: fs.readFileSync(field('body').slice(1), 'utf8') }; return prs[7]; }
    const m = p.match(/pulls\/(\d+)$/);
    if (m) return prs[m[1]];
    throw new Error(`unexpected ${p}`);
  };
  Object.assign(process.env, { TASTING_GIT: host, GIT_AUTHOR_NAME: 'T', GIT_AUTHOR_EMAIL: 't@example.com', GIT_COMMITTER_NAME: 'T', GIT_COMMITTER_EMAIL: 't@example.com', GIT_CONFIG_COUNT: '1', GIT_CONFIG_KEY_0: 'commit.gpgsign', GIT_CONFIG_VALUE_0: 'false' });
  return { host, plugin, show, calls, prs, go: (...a) => run(a, { gh }) };
}

const ENTRY = { id: `int-${'a'.repeat(32)}`, kind: 'tool_call', actor: 'dev', tool_name: 'Bash', exit_code: 0, extra: { round: 1, input: 'export API_KEY=hunter2222; pytest', output: '', signal: '' } };
function cooked(n = 5) {
  const root = tree({ 'app.py': 'one\n' });
  sh('git', ['init', '-q', root]); sh('git', ['-C', root, 'add', '-A']); sh('git', ['-C', root, 'commit', '-q', '-m', 'a']);
  const base = sh('git', ['-C', root, 'rev-parse', 'HEAD']).trim();
  write(root, { 'app.py': 'two\n', [`work/${n}/status.md`]: `issue: #${n}   lane: S   branch: b   base: ${base}\nrepo: o/shop   mode: attended\nlog:\n- 2026-01-01 dev round 1 24K done\n`, [`.git/kitchen-traces/${n}.jsonl`]: `${JSON.stringify(ENTRY)}\n` });
  sh('git', ['-C', root, 'add', 'app.py']); sh('git', ['-C', root, 'commit', '-q', '-m', 'b']);
  return root;
}

test('save: trace, diff and tokens land in the private store; saving again changes nothing', () => {
  const w = world();
  const wt = cooked();
  assert.strictEqual(w.go('save', wt, '5'), `trace saved: ${store.HOME} tasting/shop/5`);
  const read = (f) => w.show(store.HOME, `main:tasting/shop/5/${f}`);
  assert.deepStrictEqual([JSON.parse(read('item.json')).repo, JSON.parse(read('item.json')).tokens], ['o/shop', { dev: 24 }]);
  assert.match(read('diff.patch'), /\+two/);
  const head = w.show(store.HOME, 'main');
  w.go('save', wt, '5');
  assert.strictEqual(w.show(store.HOME, 'main'), head);
});

test('save: never throws, never into a public repo, one line', () => {
  assert.match(world({ homePrivate: false }).go('save', cooked(), '5'), /^TRACE NOT SAVED .* is not private[^\n]*$/);
  const w = world(); fs.rmSync(path.join(w.host, store.HOME), { recursive: true });
  assert.match(w.go('save', cooked(), '5'), /^TRACE NOT SAVED [^\n]+$/);
  assert.strictEqual(store.why({ stderr: 'Cloning into x\nwarning: harmless\nfatal: no such repo\nhint: y\n' }), 'fatal: no such repo');
  const wt = cooked(); fs.rmSync(path.join(wt, '.git/kitchen-traces'), { recursive: true });
  assert.match(w.go('save', wt, '5'), /^TRACE NOT SAVED no trace/);
});

test('judge: items without verdicts in every project, at most ten, each only once', () => {
  const w = world();
  w.go('save', cooked(), '5');
  const [state, home, one] = w.go('todo').split('\n').map((l) => l.replace(/^(HOME|ITEM) /, ''));
  assert.strictEqual(state, 'JUDGE 1 of 1');
  assert.match(fs.readFileSync(path.join(one, 'trace.md'), 'utf8'), /\[int-aaaaaaaa\] Bash/);
  write(one, { 'taste.md': '- bloat fail dev int-aaaaaaaa: too long\n- spec-gap pass\n' });
  assert.strictEqual(w.go('judged', one, '21300'), 'shop 5: 1 pass, 1 fail, 12 insufficient, 21.3K\n- bloat dev: too long [int-aaaaaaaa]');
  assert.match(w.show(store.HOME, 'main:tasting/shop/5/verdicts.json'), /"tokens": 21\.3/);
  assert.match(w.go('todo'), /^NOTHING TO JUDGE/);
  for (let n = 10; n < 22; n++) write(home, { [`tasting/shop/${n}/item.json`]: { repo: 'o/shop', date: day(n), tokens: {}, scores: {} } });
  store.push(home, 'x', 'tasting');
  assert.match(w.go('todo'), /^JUDGE 10 of 12\n/);
  assert.throws(() => w.go('close', w.host), /usage/);
  w.go('close', home); assert.ok(!fs.existsSync(home));
});

// Ten made-up items in two private projects; three fail spec-gap, two fail bloat.
function ten(w) {
  const home = w.go('todo').match(/^HOME (.+)$/m)[1];
  for (let n = 1; n <= 10; n++) {
    const repo = n % 2 ? 'shop' : 'ledger-app';
    const f = (s, k) => ({ [s]: n <= k ? { verdict: 'fail', role: 'tester', ids: ['int-aaaaaaaa'], reason: 'the refund total was never checked against the order' } : { verdict: 'pass' } });
    write(home, { [`tasting/${repo}/${n}/item.json`]: { repo: `o/${repo}`, issue: n, date: day(n), tokens: { dev: 200 }, scores: { rework: { verdict: 'fail', reason: '2' } } },
      [`tasting/${repo}/${n}/trace.md`]: '[int-aaaaaaaa] Bash: pytest src/refund/totals.py -k test_refund_total\n[int-bbbbbbbb] Bash: git commit -m "x Co-Authored-By: Claude Opus <noreply@anthropic.com> Claude-Session: https://claude.ai/code/session_1"\n', [`tasting/${repo}/${n}/diff.patch`]: 'diff --git a/src/refund/totals.py b/src/refund/totals.py\n+def refund_total(order):\n',
      [`tasting/${repo}/${n}/verdicts.json`]: { tokens: 20, scores: { ...f('spec-gap', 3), ...f('bloat', 2) } } });
  }
  store.push(home, 'ten items', 'tasting');
  return home;
}

test('ten made-up items: the right scorer is picked and one fix PR is opened, without private text and without an issue', () => {
  const w = world();
  const home = ten(w);
  assert.throws(() => w.go('clone', home, PLUGIN), /run rank first/);
  assert.match(w.go('rank', home), /^FIX spec-gap\nbudget 244K/);
  const dir = w.go('clone', home, PLUGIN);
  const body = `${dir}.md`;
  const deliver = (text, title = 'Check every criterion by script') => { fs.writeFileSync(body, text); return w.go('deliver', home, dir, '80000', title, body); };
  assert.throws(() => deliver('x'), /no change/);
  write(dir, { 'lint.js': '2\n' });
  assert.throws(() => deliver('x'), /uncommitted/);
  sh('git', ['-C', dir, 'commit', '-qam', 'lint\n\nCo-Authored-By: Claude Opus <noreply@anthropic.com>\nClaude-Session: https://claude.ai/code/session_1']);
  for (const bad of ['Seen in shop.', 'As in Ledger-App', 'see int-aaaaaaaa', 'because src/refund/totals.py broke', 'refund_total was wrong', 'so the refund total was never checked against it']) assert.throws(() => deliver(bad), /is public; take these out/, bad);
  assert.throws(() => deliver('ghp_abcdefghijklmnopqrstuvwxyz123456'), /secret/);
  assert.strictEqual(deliver('A criterion was reported as met without a check. Run the tests before you finish the work.'), 'PR http://pr/7');
  assert.match(w.prs[7].head, /^tasting\/spec-gap-/);
  assert.match(w.show(PLUGIN, `${w.prs[7].head}:roles/.claude-plugin/plugin.json`), /1\.0\.0/, 'nothing in roles/ changed');
  const [saved] = JSON.parse(w.show(store.HOME, 'main:tasting/fixes.json'));
  assert.deepStrictEqual([saved.type, saved.pr, saved.tokens, saved.items.length], ['spec-gap', 7, 80, 10]);
  assert.match(w.go('rank', home), /^OPEN FIX/);
  assert.ok(w.calls.every((c) => !/issues|merge/.test(c)), w.calls.join(' '));
});

test('a prompt change needs its test in the PR text, and raises the plugin version; a useless fix is reverted by script', () => {
  const w = world();
  const home = ten(w);
  w.go('rank', home);
  const dir = w.go('clone', home, PLUGIN);
  write(dir, { 'roles/dev/agent.md': 'Run every check.\n' }); sh('git', ['-C', dir, 'commit', '-qam', 'prompt']);
  const body = `${dir}.md`;
  fs.writeFileSync(body, 'Why.'); assert.throws(() => w.go('deliver', home, dir, '80', 'T', body), /Prompt test/);
  fs.writeFileSync(body, 'Why.\n\n## Prompt test\nBetter in both.'); w.go('deliver', home, dir, '80', 'T', body);
  assert.match(w.show(PLUGIN, `${w.prs[7].head}:roles/.claude-plugin/plugin.json`), /1\.0\.1/);

  // The user squash-merges it, another change raises the version again, and ten more items fail the same way.
  const main = w.plugin, git = (...a) => sh('git', ['-C', main, ...a]);
  git('fetch', '-q', path.join(w.host, PLUGIN), w.prs[7].head); git('merge', '-q', '--squash', 'FETCH_HEAD'); git('commit', '-q', '-m', 'fix (#7)');
  const sha = git('rev-parse', 'HEAD').trim();
  write(main, { 'roles/.claude-plugin/plugin.json': '{ "version": "1.0.2" }\n' }); git('commit', '-qam', 'later'); git('push', '-q', path.join(w.host, PLUGIN), 'HEAD:main');
  Object.assign(w.prs[7], { state: 'closed', merged_at: day(11), merge_commit_sha: sha });
  for (let n = 12; n < 22; n++) write(home, { [`tasting/shop/${n}/item.json`]: { repo: 'o/shop', date: day(n), tokens: { dev: 200 }, scores: {} }, [`tasting/shop/${n}/verdicts.json`]: { tokens: 20, scores: { 'spec-gap': { verdict: 'fail', reason: 'x' } } } });
  assert.match(w.go('rank', home), /^UNDO .*#7\n[\s\S]*pass rate 70% → 0%/);
  assert.strictEqual(w.go('undo', home), 'PR http://pr/7');
  assert.strictEqual(w.show(PLUGIN, `${w.prs[7].head}:roles/dev/agent.md`), 'Run the tests before you finish the work.\n');
  assert.match(w.show(PLUGIN, `${w.prs[7].head}:roles/.claude-plugin/plugin.json`), /1\.0\.3/);
  assert.match(w.prs[7].body, /pass rate 70% → 0%/);
});
