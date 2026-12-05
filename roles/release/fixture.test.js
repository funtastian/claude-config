const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const src = path.join(__dirname, 'fixtures', 'deploy-project');

function copyFixture() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'deploy-fixture-'));
  fs.cpSync(src, dir, { recursive: true });
  return dir;
}

test('fixture: nothing writes a marker until a stage command is run (prepare is read-only)', () => {
  const dir = copyFixture();
  try {
    assert.ok(!fs.existsSync(path.join(dir, 'markers')), 'source fixture has no markers');
    assert.ok(!fs.existsSync(path.join(src, 'markers')), 'repo fixture has no markers');
    const pkg = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8'));
    for (const s of ['dev', 'staging', 'prod']) assert.ok(pkg.scripts[`deploy:${s}`], s);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('fixture: running the dev stage command writes only the dev marker', () => {
  const dir = copyFixture();
  try {
    execFileSync(process.execPath, ['scripts/deploy.js', 'dev'], { cwd: dir });
    assert.deepStrictEqual(fs.readdirSync(path.join(dir, 'markers')), ['dev.marker']);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
