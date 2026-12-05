const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { parseBacklog } = require('./backlog.js');

const SAMPLE = [
  '# Backlog', '',
  '- [ ] First item', '  continues here', '  and here',
  '- [x] Done item', '  done detail',
  '* [ ] Second item', '',
].join('\n');

test('parseBacklog keeps open items with indented body, skips checked ones', () => {
  assert.deepStrictEqual(parseBacklog(SAMPLE), [
    { title: 'First item', body: 'continues here\nand here' },
    { title: 'Second item', body: '' },
  ]);
});

test('parseBacklog handles CRLF and no items', () => {
  assert.deepStrictEqual(parseBacklog('- [ ] A\r\n  b\r\n'), [{ title: 'A', body: 'b' }]);
  assert.deepStrictEqual(parseBacklog('# nothing\n'), []);
});

test('backlog.js CLI prints the JSON', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'backlog-'));
  try {
    const f = path.join(dir, 'BACKLOG.md');
    fs.writeFileSync(f, SAMPLE);
    const out = execFileSync('node', [path.join(__dirname, 'backlog.js'), f]).toString();
    const items = JSON.parse(out);
    assert.strictEqual(items.length, 2);
    assert.strictEqual(items[0].body, 'continues here\nand here');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
