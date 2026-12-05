// Structure test for the roles plugin. Run: node --test roles/
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const root = __dirname;
const plugin = JSON.parse(fs.readFileSync(path.join(root, '.claude-plugin', 'plugin.json'), 'utf8'));

function frontmatter(file) {
  const text = fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
  const m = text.match(/^---\n([\s\S]*?)\n---\n/);
  assert.ok(m, `${file}: frontmatter missing`);
  const fm = {};
  for (const line of m[1].split('\n')) {
    const i = line.indexOf(':');
    if (i > 0) fm[line.slice(0, i).trim()] = line.slice(i + 1).trim();
  }
  return fm;
}

test('plugin lists the ba agent', () => {
  assert.ok(plugin.agents.includes('./ba/agent.md'));
});

for (const rel of plugin.agents) {
  test(`agent ${rel}`, () => {
    const file = path.join(root, rel);
    assert.ok(fs.existsSync(file), 'file exists');
    const fm = frontmatter(file);
    for (const key of ['name', 'model', 'tools']) assert.ok(fm[key], `frontmatter has ${key}`);
    assert.ok(fs.readFileSync(file, 'utf8').length < 12000, 'under 12,000 chars');
  });
}

test('ba frontmatter', () => {
  const fm = frontmatter(path.join(root, 'ba', 'agent.md'));
  assert.strictEqual(fm.name, 'ba');
  assert.strictEqual(fm.model, 'opus');
  assert.strictEqual(fm.effort, 'high');
  assert.strictEqual(fm.tools, 'Read, Grep, Glob, Write');
  assert.strictEqual(fm.omitClaudeMd, 'true');
});

test('third-party attribution for ba sources', () => {
  const tp = fs.readFileSync(path.join(root, 'THIRD_PARTY.md'), 'utf8');
  for (const w of ['grilling', 'to-spec', 'clarify']) assert.ok(tp.includes(w), w);
  assert.ok(fs.existsSync(path.join(root, 'licenses', 'speckit.MIT.txt')));
});
