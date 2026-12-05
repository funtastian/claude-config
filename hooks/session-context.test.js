const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { pluginUpdateWarnings } = require('./session-context.js');

// Build a directory marketplace on disk whose roles plugin has the given repo version.
const makeRepo = (version) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sc-test-'));
  fs.mkdirSync(path.join(dir, '.claude-plugin'), { recursive: true });
  fs.writeFileSync(path.join(dir, '.claude-plugin', 'marketplace.json'),
    JSON.stringify({ name: 'claude-config', plugins: [{ name: 'roles', source: './roles' }] }));
  fs.mkdirSync(path.join(dir, 'roles', '.claude-plugin'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'roles', '.claude-plugin', 'plugin.json'), JSON.stringify({ name: 'roles', version }));
  return dir;
};
const installed = (version) => ({ plugins: { 'roles@claude-config': [{ scope: 'user', version }] } });
const marketplaces = (source) => ({ 'claude-config': { source } });

test('older installed version gives the update warning', () => {
  const dir = makeRepo('0.4.1');
  const out = pluginUpdateWarnings(installed('0.4.0'), marketplaces({ source: 'directory', path: dir }));
  assert.deepStrictEqual(out, ['Plugin roles@claude-config is 0.4.0, repo has 0.4.1: run claude plugin marketplace update claude-config && claude plugin update roles@claude-config, then restart.']);
});

test('same version gives nothing', () => {
  const dir = makeRepo('0.4.0');
  assert.deepStrictEqual(pluginUpdateWarnings(installed('0.4.0'), marketplaces({ source: 'directory', path: dir })), []);
});

test('github marketplace gives nothing', () => {
  assert.deepStrictEqual(pluginUpdateWarnings(installed('0.4.0'), marketplaces({ source: 'github', repo: 'funtastian/claude-config' })), []);
});

test('missing or malformed input gives nothing', () => {
  const dir = makeRepo('0.4.1');
  const m = marketplaces({ source: 'directory', path: dir });
  assert.deepStrictEqual(pluginUpdateWarnings(undefined, m), []);
  assert.deepStrictEqual(pluginUpdateWarnings(installed('0.4.0'), undefined), []);
  assert.deepStrictEqual(pluginUpdateWarnings('junk', 42), []);
  assert.deepStrictEqual(pluginUpdateWarnings({ plugins: { 'roles@claude-config': 'x' } }, m), []);
  assert.deepStrictEqual(pluginUpdateWarnings(installed('0.4.0'), marketplaces({ source: 'directory', path: path.join(dir, 'nope') })), []);
  fs.writeFileSync(path.join(dir, 'roles', '.claude-plugin', 'plugin.json'), '{broken');
  assert.deepStrictEqual(pluginUpdateWarnings(installed('0.4.0'), m), []);
});
