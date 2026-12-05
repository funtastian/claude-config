// Claude Code status line: model | ctx % | folder | git branch[*]
try {
  const { execFileSync } = require('child_process');
  const path = require('path');
  let raw = '';
  try { raw = require('fs').readFileSync(0, 'utf8'); } catch (e) {}
  let d = {};
  try { d = JSON.parse(raw.replace(/^﻿/, '')); } catch (e) {}
  const parts = [];
  const model = d.model && d.model.display_name;
  if (model) parts.push(model);
  const cw = d.context_window || {};
  let pct = cw.used_percentage;
  if (typeof pct === 'number') parts.push('ctx ' + Math.round(pct) + '%');
  const cwd = (d.workspace && d.workspace.current_dir) || d.cwd || process.cwd();
  if (cwd) parts.push(path.basename(String(cwd).replace(/[\\/]+$/, '')) || String(cwd));
  try {
    const opts = { cwd, encoding: 'utf8', timeout: 1500, windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] };
    const out = execFileSync('git', ['--no-optional-locks', 'status', '--porcelain=v1', '-b'], opts);
    const lines = out.split('\n').filter(Boolean);
    let branch = (lines[0] || '').replace(/^## /, '').replace(/^No commits yet on /, '').split('...')[0].replace(/ \[.*$/, '');
    if (branch.startsWith('HEAD (no branch)')) branch = 'detached';
    if (branch) parts.push(branch + (lines.length > 1 ? '*' : ''));
  } catch (e) {}
  process.stdout.write(parts.join(' | '));
} catch (e) {}
