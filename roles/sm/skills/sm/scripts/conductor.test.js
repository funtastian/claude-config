const test = require('node:test');
const assert = require('node:assert');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { run, slug } = require('./conductor.js');
const checks = require('./checks.js');

const sh = (cmd, args) => execFileSync(cmd, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });

// A real repo with a bare origin, and a fake GitHub with issue 5.
function kitchen(o = {}) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'conductor-'));
  const root = path.join(tmp, 'repo');
  sh('git', ['init', '-q', '--bare', '-b', 'main', path.join(tmp, 'origin.git')]);
  sh('git', ['clone', '-q', path.join(tmp, 'origin.git'), root]);
  const git = (...a) => sh('git', ['-C', root, ...a]);
  git('config', 'user.name', 'T'); git('config', 'user.email', 't@example.com'); git('config', 'core.autocrlf', 'false');
  for (const [f, t] of Object.entries({ 'app.js': 'one\n', '.gitignore': '.claude/\n', ...o.files })) { fs.mkdirSync(path.dirname(path.join(root, f)), { recursive: true }); fs.writeFileSync(path.join(root, f), t); }
  git('add', '-A'); git('commit', '-q', '-m', 'init'); git('push', '-q', 'origin', 'HEAD:main'); git('fetch', '-q');

  const hub = { issue: { state: 'open', title: 'Fix: the App crashes!', body: 'It crashes.', labels: o.labels || ['bug', 'ready'] }, comments: o.comments || [], pr: null, calls: [] };
  const gh = (a) => {
    hub.calls.push(a.join(' '));
    const p = a.find((x) => x.startsWith('repos/')).replace('repos/o/r', '');
    const field = (k) => (a.find((x) => x.startsWith(`${k}=`)) || '').slice(k.length + 1);
    if (a.includes('DELETE')) { hub.issue.labels = hub.issue.labels.filter((l) => l !== p.split('/').pop()); return '[]'; }
    if (/\/labels$/.test(p)) { hub.issue.labels.push(field('labels[]')); return '[]'; }
    if (/\/comments$/.test(p)) { hub.comments.push({ body: field('body'), author_association: 'OWNER' }); return '{}'; }
    if (/\/comments\?/.test(p)) return JSON.stringify([hub.comments]);
    if (p === '') return '{"default_branch":"main"}';
    if (p === '/issues/5') return JSON.stringify({ ...hub.issue, labels: hub.issue.labels.map((name) => ({ name })) });
    if (p.startsWith('/pulls?')) return JSON.stringify(hub.pr ? [hub.pr] : []);
    if (p === '/pulls') { hub.pr = { number: 7, html_url: 'http://pr/7' }; hub.body = fs.readFileSync(field('body').slice(1), 'utf8'); hub.title = field('title'); return JSON.stringify(hub.pr); }
    if (/check-runs/.test(p)) return '{"check_runs":[{"id":3,"name":"test","conclusion":"failure"}]}';
    if (/\/logs$/.test(p)) return '2026-01-01T00:00:00Z boom\n';
    throw new Error(`unexpected ${a.join(' ')}`);
  };
  const io = { gh, now: () => new Date(0), triage: () => '', gate: () => (o.gate || ['MERGED abc']).shift(), save: (...a) => { hub.saved = a; return o.saved || ''; } };
  const wt = path.join(root, '.claude/worktrees/5-fix-the-app-crashes');
  const k = {
    root, wt, hub, git: (...a) => sh('git', ['-C', wt, ...a]),
    go: (...a) => run(a, io),
    start: (lane, ...f) => run(['start', root, 'o/r', '5', lane, ...f], io),
    after: (...a) => run(['after', wt, ...a], io),
    put: (f, t) => { fs.mkdirSync(path.dirname(path.join(wt, f)), { recursive: true }); fs.writeFileSync(path.join(wt, f), t); },
    log: () => JSON.parse(k.git('show', 'origin/5-fix-the-app-crashes:.kitchen/log/5.json')),
    status: () => fs.readFileSync(path.join(wt, 'work/5/status.md'), 'utf8'),
  };
  k.dev = (text = 'two\n') => { k.put('app.js', text); k.put('work/5/implement.md', '# I\n## Summary\nFixed it.\n## Out of scope\n- app.js:9 odd name\n'); k.git('add', '-A'); k.git('commit', '-q', '-m', 'fix'); };
  k.review = (v) => k.put('work/5/review.md', `# R\nVERDICT: ${v}\n## Findings\n- [Important] app.js:1 wrong\n## Out of scope\n- none\n`);
  return k;
}

test('lane S from start to merge', () => {
  const k = kitchen({ files: { 'work/3/status.md': '- 2026-01-01 dev round 1 9K\n' } });
  const out = k.start('S');
  assert.match(out, /^NEXT roles:dev\nISSUE: #5 \(spec: .*work\/5\/issue\.md\)\nWORKTREE: .*\nBASE: [0-9a-f]{40}\nROUND: 1 {3}REVIEW: none\nANSWERS: none$/);
  assert.deepStrictEqual(k.hub.issue.labels, ['bug', 'in-progress']);
  assert.ok(!fs.existsSync(path.join(k.wt, 'work/3')) && fs.existsSync(path.join(k.wt, '.kitchen/log/3.json')));
  k.dev();
  assert.match(k.after('dev', 'done', '24'), /^NEXT roles:reviewer/);
  k.review('approve');
  assert.match(k.after('reviewer', 'approve', '30'), /^FINISH /);
  const end = k.go('finish', k.wt);
  assert.match(end, /^MERGED abc\nPR http:\/\/pr\/7\nfindings to file:\n- app\.js:9 odd name$/);
  assert.deepStrictEqual(k.hub.issue.labels, ['bug']);
  assert.strictEqual(k.hub.title, 'Fix: the App crashes!');
  assert.match(k.hub.body, /^Fixed it\.\n\nVERDICT: approve\n\n\[implement\.md\]\(https:\/\/github\.com\/o\/r\/blob\/[0-9a-f]{40}\/work\/5\/implement\.md\) · .*\n\nCloses #5$/);
  assert.deepStrictEqual(k.log(), { issue: 5, date: k.log().date, lane: 'S', devRounds: 1, tokens: { dev: 24, reviewer: 30 }, overBudget: [] });
  assert.ok(k.hub.comments.every((c) => c.body.includes('<!-- roles -->')));
});

test('lane L walks every role; the architect gets one conflict, then it parks', () => {
  const k = kitchen({ labels: ['story'] });
  assert.match(k.start('L'), /^NEXT roles:ba[\s\S]*MODE: story\nANSWERS: none$/);
  k.put('work/5/plan.md', '# P\n## Decided for you\n1. Color: (a) red\n');
  assert.match(k.after('ba', 'done', '30'), /^NEXT roles:explorer/);
  k.put('work/5/explore.md', 'x');
  assert.match(k.after('explorer', 'done', '20'), /^NEXT roles:architect[\s\S]*MODE: full$/);
  assert.match(k.after('architect', 'handback', '20', 'AC1', 'cannot', 'work'), /^NEXT roles:ba[\s\S]*MODE: revise\nANSWERS: none\nCONFLICT: AC1 cannot work$/);
  assert.match(k.after('ba', 'done', '10'), /^NEXT roles:architect/);
  k.put('work/5/design.md', '## Coverage\nCoverage: 1/2; unserved tasks: none\n');
  assert.match(k.after('architect', 'done', '50'), /^NEXT roles:architect[\s\S]*PROBLEM .*coverage is 1\/2/);
  k.put('work/5/design.md', '## Coverage\nCoverage: 2/2; unserved tasks: none\n');
  assert.match(k.after('architect', 'done', '50'), /^NEXT roles:dev/);
  k.dev();
  assert.match(k.after('dev', 'done', '200'), /^NEXT roles:tester/);
  assert.match(k.status(), /dev round 1 200K done OVER BUDGET/);
  k.put('work/5/test.md', 'STATUS: pass\n'); k.put('tests/test_a.py', 'x');
  assert.match(k.after('tester', 'pass', '20'), /^NEXT roles:reviewer/);
  assert.match(k.git('show', '--name-only', '--format=', 'HEAD'), /tests\/test_a\.py/);

  const j = kitchen();
  j.start('L'); j.put('work/5/plan.md', 'x'); j.after('ba', 'done', '1'); j.put('work/5/explore.md', 'x'); j.after('explorer', 'done', '1');
  j.after('architect', 'handback', '1', 'one'); j.after('ba', 'done', '1');
  assert.match(j.after('architect', 'handback', '1', 'two'), /^PARKED second conflict: two/);
  assert.match(j.after('architect', 'handback', '1', 'too big, slice it'), /^SLICE 5$/);
});

test('finish saves the trace; a failure is one line and holds nothing up', () => {
  const k = kitchen({ saved: 'TRACE NOT SAVED unreachable' });
  k.start('S'); k.dev(); k.after('dev', 'done', '1'); k.review('approve'); k.after('reviewer', 'approve', '1');
  assert.match(k.go('finish', k.wt), /^MERGED abc\nPR http:\/\/pr\/7\nTRACE NOT SAVED unreachable\nfindings/);
  assert.deepStrictEqual(k.hub.saved, [k.wt.replace(/\\/g, '/'), '5']);
});

test('start and then answer is one dispatch, checked from where it began', () => {
  const k = kitchen();
  k.start('M');
  assert.match(k.go('answer', k.wt, 'blue'), /^NEXT roles:ba[\s\S]*ANSWERS: blue$/);
  assert.strictEqual(k.status().match(/ba round 1 dispatched/g).length, 1);
  k.put('work/5/plan.md', 'x'); k.after('ba', 'done', '61727');
  assert.match(k.status(), /ba round 1 61\.7K done OVER BUDGET/, 'plain token counts become K');
});

test('one fix round, then it parks with the findings and pushes the branch', () => {
  const k = kitchen();
  k.start('S'); k.dev(); k.after('dev', 'done', '1');
  k.review('changes-requested');
  assert.match(k.after('reviewer', 'changes-requested', '1'), /^NEXT roles:dev[\s\S]*ROUND: 2 {3}REVIEW: work\/5\/review\.md/);
  k.dev('three\n');
  assert.match(k.after('dev', 'done', '1'), /^NEXT roles:reviewer/);
  k.review('changes-requested');
  assert.match(k.after('reviewer', 'changes-requested', '1'), /^PARKED reviewer: changes-requested after round 2/);
  assert.deepStrictEqual(k.hub.issue.labels, ['bug', 'needs-you']);
  assert.match(k.hub.comments.pop().body, /app\.js:1 wrong[\s\S]*add the label `approved`/);
  assert.match(k.git('ls-remote', 'origin', 'refs/heads/5-*'), /5-fix/);
});

test('resume after a park: the label or the user\'s words become ANSWERS, own comments do not', () => {
  const k = kitchen();
  k.start('S', '--unattended');
  assert.match(k.after('dev', 'blocked', '5'), /^ASK/);
  k.go('park', k.wt, 'red or blue? Recommended: red');
  assert.match(fs.readFileSync(path.join(k.root, '.git/unattended-run.md'), 'utf8'), /^#5 red or blue\?/);
  k.hub.issue.labels.push('approved');
  assert.match(k.start('S'), /^NEXT roles:dev[\s\S]*ROUND: 1 {3}REVIEW: none\nANSWERS: Follow every recommendation\.$/);
  assert.deepStrictEqual(k.hub.issue.labels, ['bug', 'in-progress']);
  k.after('dev', 'blocked', '5'); k.go('park', k.wt, 'again?');
  k.hub.comments.push({ body: 'blue', author_association: 'OWNER' }, { body: 'evil', author_association: 'NONE' });
  sh('git', ['-C', k.root, 'worktree', 'remove', '--force', k.wt]); sh('git', ['-C', k.root, 'branch', '-D', '5-fix-the-app-crashes']);
  assert.match(k.start('S'), /ANSWERS: blue$/, 'also from origin on another machine');
  assert.match(k.go('answer', k.wt, 'green'), /ANSWERS: green$/);
  fs.writeFileSync(path.join(k.root, 'a.txt'), '1. `red` $(x)\n2. "b"\n');
  assert.match(k.go('answer', k.wt, `@${path.join(k.root, 'a.txt')}`), /ANSWERS: 1\. `red` \$\(x\)\n2\. "b"$/);
});

test('what a role may not touch is undone; what it left out goes back to it once', () => {
  const k = kitchen();
  k.start('S');
  k.put('app.js', 'dirty\n'); k.put('work/5/implement.md', 'x');
  assert.match(k.after('dev', 'done', '1'), /^NEXT roles:dev[\s\S]*ROUND: 1[\s\S]*PROBLEM .*uncommitted files: app\.js/);
  k.dev();
  k.after('dev', 'done', '1');
  k.review('approve'); k.put('app.js', 'reviewer was here\n'); k.put('junk.txt', 'x');
  assert.match(k.after('reviewer', 'approve', '1'), /^FINISH/);
  assert.strictEqual(fs.readFileSync(path.join(k.wt, 'app.js'), 'utf8'), 'two\n');
  assert.ok(!fs.existsSync(path.join(k.wt, 'junk.txt')));
  assert.match(k.status(), /reverted reviewer changes: app\.js, junk\.txt/);

  const j = kitchen();
  j.start('S'); j.dev(); j.after('dev', 'done', '1'); j.review('changes-requested');
  assert.match(j.after('reviewer', 'approve', '1'), /PROBLEM .*you returned approve, but your file says changes-requested/);
  assert.match(j.after('reviewer', 'approve', '1'), /^PARKED reviewer: you returned approve/);
});

test('committed non-test changes of the tester are reverted', () => {
  const k = kitchen();
  k.start('M'); k.put('work/5/plan.md', 'x'); k.after('ba', 'done', '1'); k.dev(); k.after('dev', 'done', '1');
  k.put('app.js', 'tester\n'); k.put('new.js', 'x'); k.put('tests/a.test.js', 'x'); k.put('work/5/test.md', 'STATUS: pass\n');
  k.git('add', '-A'); k.git('commit', '-q', '-m', 'sneaky');
  assert.match(k.after('tester', 'pass', '1'), /^NEXT roles:reviewer/);
  assert.strictEqual(k.git('show', 'HEAD:app.js'), 'two\n');
  assert.deepStrictEqual(k.git('ls-files').split('\n').filter((f) => /new|a\.test/.test(f)), ['tests/a.test.js']);
});

test('an objection revises the plan and opens a new dev round without using up the fix round', () => {
  const k = kitchen();
  k.start('M'); k.put('work/5/plan.md', 'x'); k.after('ba', 'done', '1'); k.dev(); k.after('dev', 'done', '1');
  k.put('work/5/test.md', 'STATUS: fail\n'); assert.match(k.after('tester', 'fail', '1'), /ROUND: 2/);
  assert.match(k.go('object', k.wt, '2b,', 'please'), /^NEXT roles:ba[\s\S]*MODE: revise\nANSWERS: 2b, please/);
  assert.match(k.after('ba', 'done', '1'), /^NEXT roles:dev[\s\S]*ROUND: 3/);
  k.dev('four\n'); k.after('dev', 'done', '1');
  k.put('work/5/test.md', 'STATUS: fail\n');
  assert.match(k.after('tester', 'fail', '1'), /ROUND: 4/);
});

test('finish: a hold asks for the user, failed CI gets the fix round with its log, pending changes nothing', () => {
  const k = kitchen({ gate: ['PENDING CI is still running', 'HOLD CI failed', 'HOLD new feature'] });
  k.start('S'); k.dev(); k.after('dev', 'done', '1'); k.review('approve'); k.after('reviewer', 'approve', '1');
  assert.match(k.go('finish', k.wt), /^PENDING/);
  assert.match(k.go('finish', k.wt), /^HOLD CI failed\nNEXT roles:dev[\s\S]*ROUND: 2 {3}REVIEW: work\/5\/ci\.md/);
  assert.match(fs.readFileSync(path.join(k.wt, 'work/5/ci.md'), 'utf8'), /## test\nboom/);
  k.dev('three\n'); k.after('dev', 'done', '1'); k.review('approve'); k.after('reviewer', 'approve', '1');
  assert.match(k.go('finish', k.wt), /^HOLD new feature\nPR /);
  assert.deepStrictEqual(k.hub.issue.labels, ['bug', 'needs-you']);
  assert.strictEqual(k.hub.calls.filter((c) => c.includes('title=')).length, 1, 'one PR');
});

test('start stops on closed issues and open PRs, slices epics, and lane XS is yours', () => {
  const k = kitchen({ labels: ['chore', 'approved'] });
  assert.match(k.start('XS'), /^NEXT you: make the edit/);
  k.hub.pr = { html_url: 'http://pr/7' }; k.hub.issue.labels.push('approved');
  assert.match(k.start('S'), /^STOP #5 already has an open PR/);
  assert.ok(!k.hub.issue.labels.includes('approved'));
  k.hub.issue.labels.push('epic'); assert.strictEqual(k.start('L'), 'SLICE 5');
  k.hub.issue.state = 'closed'; assert.match(k.start('L'), /^STOP #5 is closed/);
  assert.strictEqual(slug('Ünïcode & "quotes" $(rm -rf /) a b c d'), 'n-code-quotes-rm-rf');
  for (const a of [[], ['start', k.root, 'o/r', 'x', 'S'], ['after', k.wt, 'dev', 'pass', '1'], ['after', k.wt, 'dev', 'done'], ['park', k.wt]]) assert.throws(() => k.go(...a), /usage/);
});

test('checks: one run per state of the code, records do not count, uncommitted code is never reused', () => {
  const k = kitchen({ files: { 'run.js': "require('fs').appendFileSync(process.env.OUT, 'x'); console.log('hi'); process.exit(Number(process.env.CODE || 0));" } });
  k.start('S');
  const out = path.join(k.root, '..', 'count');
  const go = (...env) => { let t = ''; const exit = checks.run([k.wt, '--', `OUT=${out}`, ...env, process.execPath, 'run.js'], { write: (s) => { t += s; } }); return [exit, t.trimEnd().split('\n').pop()]; };
  const count = () => fs.readFileSync(out, 'utf8').length;
  assert.match(go()[1], /^PASS exit 0, \d+ s$/);
  k.put('work/5/implement.md', 'x'); k.git('add', '-A'); k.git('commit', '-q', '-m', 'records');
  assert.match(go()[1], /reused: same code/);
  assert.strictEqual(count(), 1);
  k.put('app.js', 'new\n');
  assert.match(go()[1], /with 1 uncommitted files/); assert.match(go()[1], /uncommitted/);
  assert.strictEqual(count(), 3);
  k.git('add', '-A'); k.git('commit', '-q', '-m', 'code');
  assert.ok(!/reused/.test(go()[1]));
  assert.deepStrictEqual([go('CODE=3')[0], go('CODE=3')[0]], [3, 3]);
  assert.strictEqual(count(), 6, 'a failure is run again: its cause may be the machine');
  assert.throws(() => checks.run([k.wt, '--', 'rm', '-rf', 'x']), /not a check command/);
});

test('checks: another program behind the same name is another run', { skip: process.platform === 'win32' }, () => {
  const k = kitchen({ files: { 'run.js': '' } });
  k.start('S');
  const venv = (n) => { const d = path.join(k.root, '..', n); fs.mkdirSync(d); fs.writeFileSync(path.join(d, 'python'), `#!/bin/sh\necho ${n}\n`, { mode: 0o755 }); return `PATH=${d}:${process.env.PATH}`; };
  const go = (p) => { let t = ''; checks.run([k.wt, '--', p, 'python', 'x'], { write: (s) => { t += s; } }); return t; };
  const [a, b] = [venv('one'), venv('two')];
  const old = process.env.PATH;
  try {
    for (const [p, want] of [[a, /one/], [b, /two/]]) { process.env.PATH = p.slice(5); const t = go('X=1'); assert.match(t, want); assert.doesNotMatch(t, /reused/); }
    assert.match(go('X=1'), /two[\s\S]*reused/);
  } finally { process.env.PATH = old; }
});

const planned = (k) => { k.start('T'); k.put('work/5/plan.md', 'x'); k.after('ba', 'done', '1'); k.dev(); k.after('dev', 'done', '1'); };

test('lane T runs BA, Dev and Reviewer only, and tells the Reviewer the lane', () => {
  const k = kitchen();
  assert.match(k.start('T'), /^NEXT roles:ba/);
  k.put('work/5/plan.md', 'x');
  assert.match(k.after('ba', 'done', '1'), /^NEXT roles:dev/);
  k.dev();
  assert.match(k.after('dev', 'done', '1'), /^NEXT roles:reviewer[\s\S]*\nLANE: T$/);
  k.review('approve');
  assert.match(k.after('reviewer', 'approve', '1'), /^FINISH /);
});

test('lane T parked at the Dev resumes at the Dev with the answers', () => {
  const k = kitchen();
  k.start('T'); k.put('work/5/plan.md', 'x'); k.after('ba', 'done', '1');
  k.after('dev', 'blocked', '1'); k.go('park', k.wt, 'red or blue? Recommended: red');
  k.hub.issue.labels.push('approved');
  assert.match(k.start('T'), /^NEXT roles:dev[\s\S]*ANSWERS: Follow every recommendation\.$/);
});

test('lane T has one fix round, then it parks', () => {
  const k = kitchen();
  planned(k); k.review('changes-requested');
  assert.match(k.after('reviewer', 'changes-requested', '1'), /^NEXT roles:dev[\s\S]*ROUND: 2/);
  k.dev('three\n');
  assert.match(k.after('dev', 'done', '1'), /^NEXT roles:reviewer/);
  k.review('changes-requested');
  assert.match(k.after('reviewer', 'changes-requested', '1'), /^PARKED /);
});

test('an objection in lane T goes BA, Dev, Reviewer', () => {
  const k = kitchen();
  planned(k);
  assert.match(k.go('object', k.wt, '2b'), /^NEXT roles:ba[\s\S]*MODE: revise/);
  assert.match(k.after('ba', 'done', '1'), /^NEXT roles:dev/);
  k.dev('three\n');
  assert.match(k.after('dev', 'done', '1'), /^NEXT roles:reviewer/);
});

test('lane T flags a role over its lane T budget and logs the lane', () => {
  const k = kitchen();
  k.start('T'); k.put('work/5/plan.md', 'x'); k.after('ba', 'done', '1'); k.dev(); k.after('dev', 'done', '200');
  assert.match(k.status(), /dev round 1 200K done OVER BUDGET$/m);
  k.review('approve'); k.after('reviewer', 'approve', '1'); k.go('finish', k.wt);
  assert.deepStrictEqual([k.log().lane, k.log().overBudget], ['T', ['dev round 1']]);
});

test('outside lane T the Reviewer is not told a lane, so no rule comparison is asked (#126)', () => {
  const s = kitchen();
  s.start('S'); s.dev();
  const inS = s.after('dev', 'done', '1');
  const m = kitchen();
  m.start('M'); m.put('work/5/plan.md', 'x'); m.after('ba', 'done', '1'); m.dev(); m.after('dev', 'done', '1');
  m.put('work/5/test.md', '# T\nSTATUS: pass\n');
  const inM = m.after('tester', 'pass', '1');
  for (const prompt of [inS, inM]) {
    assert.match(prompt, /^NEXT roles:reviewer/);
    assert.doesNotMatch(prompt, /^LANE:/m);
  }
});
