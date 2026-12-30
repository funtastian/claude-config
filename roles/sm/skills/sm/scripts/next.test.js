const test = require('node:test');
const assert = require('node:assert');
const { pickNext, formatIssue, run } = require('./next.js');

let seq = 0;
const issue = (number, labels, o = {}) => ({
  number,
  title: o.title || `Issue ${number}`,
  body: o.body || '',
  created_at: o.created_at || `2026-01-${String(10 + (seq++ % 18)).padStart(2, '0')}T00:00:00Z`,
  labels: labels.map((name) => ({ name })),
  ...(o.pull_request ? { pull_request: {} } : {}),
});

test('bugs come before stories regardless of priority', () => {
  const picked = pickNext([issue(1, ['story', 'prio:1']), issue(2, ['bug', 'sev:3', 'prio:3'])]);
  assert.strictEqual(picked.number, 2);
});

test('bugs are ordered by severity, missing severity counts as 3', () => {
  const picked = pickNext([issue(1, ['bug']), issue(2, ['bug', 'sev:2']), issue(3, ['bug', 'sev:3'])]);
  assert.strictEqual(picked.number, 2);
});

test('same severity is ordered by priority, missing priority counts as 3', () => {
  const picked = pickNext([issue(1, ['bug', 'sev:1']), issue(2, ['bug', 'sev:1', 'prio:2'])]);
  assert.strictEqual(picked.number, 2);
});

test('same severity and priority picks the oldest', () => {
  const picked = pickNext([
    issue(1, ['bug', 'sev:1', 'prio:1'], { created_at: '2026-03-01T00:00:00Z' }),
    issue(2, ['bug', 'sev:1', 'prio:1'], { created_at: '2026-02-01T00:00:00Z' }),
  ]);
  assert.strictEqual(picked.number, 2);
});

test('non-bugs are ordered by priority then age', () => {
  const picked = pickNext([
    issue(1, ['story', 'prio:3'], { created_at: '2026-01-01T00:00:00Z' }),
    issue(2, ['chore', 'prio:1'], { created_at: '2026-02-01T00:00:00Z' }),
  ]);
  assert.strictEqual(picked.number, 2);
});

for (const label of ['blocked', 'needs-you', 'in-progress', 'epic']) {
  test(`issues labeled ${label} are skipped`, () => {
    const picked = pickNext([issue(1, ['bug', 'sev:1', label]), issue(2, ['story'])]);
    assert.strictEqual(picked.number, 2);
  });
}

test('approved lifts needs-you, but no other skip label', () => {
  assert.strictEqual(pickNext([issue(1, ['story', 'needs-you', 'approved'])]).number, 1);
  for (const l of ['blocked', 'in-progress', 'epic']) assert.strictEqual(pickNext([issue(1, ['story', 'needs-you', 'approved', l])]), null, l);
});

test('unattended: an outsider\'s issue waits until a collaborator labels it ready', () => {
  const by = (who, labels) => ({ ...issue(1, labels), author_association: who });
  assert.strictEqual(pickNext([by('NONE', ['bug'])], true), null);
  assert.strictEqual(pickNext([by('CONTRIBUTOR', ['bug'])], true), null);
  assert.strictEqual(pickNext([by('NONE', ['bug', 'ready'])], true).number, 1);
  assert.strictEqual(pickNext([by('OWNER', ['bug'])], true).number, 1);
  assert.strictEqual(pickNext([by('NONE', ['bug'])]).number, 1);
});

test('unattended: an issue the kitchen filed itself waits for ready or approved', () => {
  const own = (labels, body = '') => pickNext([{ ...issue(1, labels), body }], true);
  assert.strictEqual(own(['chore', 'from-kitchen']), null);
  assert.strictEqual(own(['chore'], 'x\nFound while working on #3.'), null);
  assert.strictEqual(own(['chore', 'from-kitchen', 'ready']).number, 1);
  assert.strictEqual(own(['chore', 'from-kitchen', 'approved']).number, 1);
  assert.strictEqual(pickNext([issue(1, ['chore', 'from-kitchen'])]).number, 1);
});

test('an issue blocked by an open issue is skipped', () => {
  const picked = pickNext([
    issue(5, ['story', 'prio:1'], { body: 'Blocked by #3, #9' }),
    issue(3, ['story', 'prio:3']),
  ]);
  assert.strictEqual(picked.number, 3);
});

test('an issue whose blockers are all closed is eligible', () => {
  const picked = pickNext([issue(5, ['story'], { body: 'text\nBlocked by #3, #9\nmore' })]);
  assert.strictEqual(picked.number, 5);
});

test('pull requests are never picked', () => {
  const picked = pickNext([issue(1, ['bug', 'sev:1'], { pull_request: true }), issue(2, ['story'])]);
  assert.strictEqual(picked.number, 2);
});

test('no eligible issue gives null', () => {
  assert.strictEqual(pickNext([issue(1, ['blocked'])]), null);
});

test('formatIssue prints number, type, sev/prio labels and title', () => {
  const line = formatIssue(issue(12, ['bug', 'sev:1', 'prio:2', 'ready'], { title: 'Broken thing' }));
  assert.strictEqual(line, '#12 bug sev:1 prio:2 — Broken thing');
});

test('run prints BACKLOG EMPTY for an empty backlog', () => {
  const out = run(['o/r'], () => '[]');
  assert.strictEqual(out, 'BACKLOG EMPTY');
});

test('run picks from paginated gh output via the injected runner', () => {
  const calls = [];
  const gh = (args) => {
    calls.push(args);
    return JSON.stringify([[issue(1, ['story'])], [issue(2, ['bug', 'sev:1'], { title: 'Bad' })]]);
  };
  const out = run(['o/r'], gh);
  assert.strictEqual(out, '#2 bug sev:1 — Bad');
  assert.ok(calls[0].includes('api') && calls[0].some((a) => a.includes('repos/o/r/issues')));
});

test('label names match case-insensitively (Bug ranks as a bug, Blocked is skipped)', () => {
  const picked = pickNext([issue(1, ['story', 'prio:1']), issue(2, ['Bug', 'SEV:3']), issue(3, ['Bug', 'Blocked'])]);
  assert.strictEqual(picked.number, 2);
});

test('only numbers directly after Blocked by count as blockers', () => {
  const free = pickNext([issue(5, ['story'], { body: 'Blocked by #3. See #11' }), issue(11, ['epic'])]);
  assert.strictEqual(free.number, 5);
});

test('owner/repo#n is never a local blocker', () => {
  const picked = pickNext([issue(5, ['story', 'prio:1'], { body: 'Blocked by other/repo#3' }), issue(3, ['story', 'prio:3'])]);
  assert.strictEqual(picked.number, 5);
});

test('comma and "and" separated lists after Blocked by all count', () => {
  const picked = pickNext([
    issue(9, ['story', 'prio:1'], { body: 'blocked by #5, #6 and #7' }),
    issue(7, ['epic']),
    issue(8, ['story', 'prio:3']),
  ]);
  assert.strictEqual(picked.number, 8);
  const eligible = pickNext([issue(9, ['story'], { body: 'Blocked by #5, #6 and #7' }), issue(7, ['story', 'prio:3'])]);
  assert.strictEqual(eligible.number, 7);
});

test('unattended skips human-step and picks the next ranked item', () => {
  const issues = [issue(1, ['story', 'prio:1', 'human-step']), issue(2, ['story', 'prio:2'])];
  assert.strictEqual(pickNext(issues, true).number, 2);
});

test('unattended with only human-step items gives BACKLOG EMPTY', () => {
  const out = run(['o/r', 'unattended'], () => JSON.stringify([[issue(1, ['story', 'human-step'])]]));
  assert.strictEqual(out, 'BACKLOG EMPTY');
});

test('attended still picks human-step', () => {
  const issues = [issue(1, ['story', 'prio:1', 'human-step']), issue(2, ['story', 'prio:2'])];
  assert.strictEqual(pickNext(issues).number, 1);
  const out = run(['o/r'], () => JSON.stringify([issues]));
  assert.ok(out.startsWith('#1 '));
});
