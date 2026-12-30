// Raises the roles plugin's version once per branch that changes it: installed copies are cached per version.
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const FILE = 'roles/.claude-plugin/plugin.json';

module.exports = (dir, base) => {
  const git = (...a) => execFileSync('git', ['-C', dir, ...a], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  const file = path.join(dir, FILE);
  if (!fs.existsSync(file) || !git('diff', '--name-only', base, 'HEAD', '--', 'roles').trim()) return;
  const text = fs.readFileSync(file, 'utf8');
  const v = (t) => JSON.parse(t).version;
  if (v(text) !== v(git('show', `${base}:${FILE}`))) return;
  const next = v(text).replace(/\d+$/, (x) => Number(x) + 1);
  fs.writeFileSync(file, text.replace(`"${v(text)}"`, `"${next}"`));
  git('add', '--', FILE);
  git('commit', '-q', '-m', `roles ${next}`);
};
