#!/usr/bin/env node
// SessionStart hook: give Claude the project's git state and next backlog item
// (cross-platform port of session-context.ps1). Prints nothing outside git repos /
// projects without BACKLOG.md, and nothing on any error.
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

// safe.directory=*: cloud sessions can hit git's "dubious ownership" check (repo cloned
// by another user), which would silently empty every result. Read-only commands only.
const git = (dir, args) => {
  try {
    return execFileSync('git', ['-c', 'safe.directory=*', '-C', dir, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 5000 });
  } catch { return null; }
};

const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));

// Plugins installed from a directory marketplace are cached copies per version: warn when
// the repo's plugin.json version differs from the installed one. Pure given the two parsed
// plugin-state files; any missing or malformed piece yields no line.
function pluginUpdateWarnings(installed, marketplaces) {
  const out = [];
  try {
    for (const [key, entries] of Object.entries((installed && installed.plugins) || {})) {
      try {
        const at = key.lastIndexOf('@');
        const name = key.slice(0, at), market = key.slice(at + 1);
        const src = marketplaces && marketplaces[market] && marketplaces[market].source;
        if (at < 1 || !src || src.source !== 'directory' || !src.path) continue;
        const have = entries[0].version;
        const listing = readJson(path.join(src.path, '.claude-plugin', 'marketplace.json'));
        const plugin = listing.plugins.find((p) => p.name === name);
        const repo = readJson(path.join(src.path, plugin.source, '.claude-plugin', 'plugin.json')).version;
        if (have && repo && have !== repo) {
          out.push(`Plugin ${key} is ${have}, repo has ${repo}: run claude plugin marketplace update ${market} && claude plugin update ${key}, then restart.`);
        }
      } catch {}
    }
  } catch {}
  return out;
}

function main() {
let raw = '';
process.stdin.on('data', (d) => (raw += d)).on('end', () => {
  try {
    let dir = null;
    try { dir = JSON.parse(raw).cwd; } catch {}
    if (!dir) dir = process.cwd();
    const out = [];

    const inRepo = (git(dir, ['rev-parse', '--is-inside-work-tree']) || '').trim() === 'true';
    // Cloud sessions may check out a detached HEAD: fall back to the short commit id.
    let branch = inRepo ? (git(dir, ['branch', '--show-current']) || '').trim() : '';
    if (inRepo && !branch) branch = `(detached at ${(git(dir, ['rev-parse', '--short', 'HEAD']) || '?').trim()})`;
    if (inRepo) {
      const status = (git(dir, ['status', '--short']) || '').split(/\r?\n/).filter(Boolean);
      const track = (git(dir, ['rev-list', '--left-right', '--count', '@{u}...HEAD']) || '').trim();
      let sync = '';
      if (track) {
        const [behind, ahead] = track.split(/\s+/).map(Number);
        if (ahead > 0 || behind > 0) sync = `, ahead ${ahead} / behind ${behind}`;
      }
      out.push(`Git: branch ${branch}, ${status.length} changed file(s)${sync}`);
      out.push(...status.slice(0, 8).map((s) => `  ${s}`));
      if (status.length > 8) out.push('  ...');
      out.push('Work requests → /roles:sm (plain questions: answer directly).');
    }

    const backlog = path.join(dir, 'BACKLOG.md');
    if (fs.existsSync(backlog)) {
      const open = fs.readFileSync(backlog, 'utf8').split(/\r?\n/).filter((l) => /^\s*[-*] \[ \]/.test(l));
      if (open.length) {
        let next = open[0].replace(/^\s*[-*] \[ \]\s*/, '').trim();
        if (next.length > 220) next = next.slice(0, 220) + '...';
        out.push(`Backlog: ${open.length} open item(s). Next: ${next}`);
      } else {
        out.push('Backlog: no open items.');
      }
    }

    try {
      const base = path.join(require('os').homedir(), '.claude', 'plugins');
      out.push(...pluginUpdateWarnings(readJson(path.join(base, 'installed_plugins.json')), readJson(path.join(base, 'known_marketplaces.json'))));
    } catch {}

    if (out.length) process.stdout.write(['Session context (from SessionStart hook):', ...out].join('\n') + '\n');
  } catch {}
});
}

module.exports = { pluginUpdateWarnings };
if (require.main === module) main();
