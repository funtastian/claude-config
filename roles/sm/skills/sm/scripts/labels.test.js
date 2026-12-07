const test = require('node:test');
const assert = require('node:assert');
const { STANDARD, missingLabels, run } = require('./labels.js');

const names = STANDARD.map((l) => l.name);

test('the standard set covers type, sev, prio and status labels', () => {
  for (const n of ['story', 'bug', 'chore', 'sev:1', 'sev:2', 'sev:3', 'prio:1', 'prio:2', 'prio:3', 'ready', 'in-progress', 'blocked', 'needs-you', 'epic', 'human-step']) {
    assert.ok(names.includes(n), n);
  }
});

test('missingLabels returns only the absent ones', () => {
  const missing = missingLabels(['bug', 'ready']).map((l) => l.name);
  assert.deepStrictEqual(missing, names.filter((n) => n !== 'bug' && n !== 'ready'));
});

test('missingLabels is case-insensitive like GitHub', () => {
  assert.strictEqual(missingLabels(names.map((n) => n.toUpperCase())).length, 0);
});

function fakeGh(existing) {
  const created = [];
  const gh = (args) => {
    if (args.includes('-X') && args.includes('POST')) {
      created.push(args.find((a) => a.startsWith('name=')).slice(5));
      return '{}';
    }
    return JSON.stringify([existing.map((name) => ({ name }))]);
  };
  return { gh, created };
}

test('run creates exactly the missing labels and leaves existing ones alone', () => {
  const { gh, created } = fakeGh(['bug', 'foo']);
  run(['o/r'], gh);
  assert.deepStrictEqual(created, names.filter((n) => n !== 'bug'));
});

test('a second run creates nothing', () => {
  const { gh, created } = fakeGh(names);
  const out = run(['o/r'], gh);
  assert.deepStrictEqual(created, []);
  assert.match(out, /0 created/);
});

test('run creates human-step when only it is missing and lists it; a rerun does not', () => {
  const without = names.filter((n) => n !== 'human-step');
  const first = fakeGh(without);
  const out = run(['o/r'], first.gh);
  assert.deepStrictEqual(first.created, ['human-step']);
  assert.match(out, /1 created: human-step/);
  const second = fakeGh(names);
  run(['o/r'], second.gh);
  assert.deepStrictEqual(second.created, []);
});
