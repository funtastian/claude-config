#!/usr/bin/env node
// Usage: node scan.js <dir>
// Pre-push scan: prints files over 50 MB and likely secrets as <path>[:line]: <what>; exits 1 if any.
// Also scans every blob reachable from any ref when the folder is a git repo with commits.
// Respects .gitignore (git ls-files --cached --others --exclude-standard); without git it walks the folder.
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const MAX_BYTES = 50 * 1024 * 1024;
const MAX_TEXT = 5 * 1024 * 1024; // larger text files are not content-scanned

const PATTERNS = [
  ['private key', /-----BEGIN (?:[A-Z]+ )*PRIVATE KEY-----/],
  ['GitHub token', /\bghp_[A-Za-z0-9]{36}\b/],
  ['GitHub token', /\bgithub_pat_[A-Za-z0-9_]{22,}/],
  ['Anthropic key', /\bsk-ant-[A-Za-z0-9_-]{20,}/],
  ['API key', /\bsk-[A-Za-z0-9_-]{20,}/],
  ['AWS access key', /\bAKIA[0-9A-Z]{16}\b/],
  ['password assignment', /(?<![A-Za-z0-9])(?:password|passwd|secret|api[_-]?key)["']?\s*[=:]\s*["']?(?!process\.|os\.|ENV|getenv)[^\s"'$<>{}()\[\]]{6,}/i],
];

// Pure: returns [{line, what}] for one file's text.
function findSecrets(text) {
  const out = [];
  text.split(/\r?\n/).forEach((l, i) => {
    for (const [what, re] of PATTERNS) {
      if (re.test(l)) { out.push({ line: i + 1, what }); break; }
    }
  });
  return out;
}

function isEnvFile(rel) {
  const b = path.basename(rel);
  return (b === '.env' || b.startsWith('.env.')) && !/\.(example|sample|template)$/.test(b);
}

function listFiles(dir) {
  try {
    const raw = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], {
      cwd: dir, stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 1 << 28,
    }).toString();
    return raw.split('\0').filter(Boolean);
  } catch {
    const out = [];
    (function walk(d) {
      for (const e of fs.readdirSync(path.join(dir, d), { withFileTypes: true })) {
        const rel = d ? `${d}/${e.name}` : e.name;
        if (e.isDirectory()) { if (e.name !== '.git' && e.name !== 'node_modules') walk(rel); }
        else out.push(rel);
      }
    })('');
    return out;
  }
}

// Every blob reachable from any ref: a secret or big file committed once and removed later is still pushed.
function scanHistory(dir) {
  const git = (args, input) => execFileSync('git', args, { cwd: dir, input, maxBuffer: 1 << 28, stdio: ['pipe', 'pipe', 'ignore'] });
  let raw;
  try { raw = git(['rev-list', '--objects', '--all']).toString(); } catch { return []; }
  const paths = new Map();
  for (const l of raw.split('\n')) {
    const i = l.indexOf(' ');
    if (i > 0 && !paths.has(l.slice(0, i))) paths.set(l.slice(0, i), l.slice(i + 1));
  }
  if (!paths.size) return [];
  const findings = [];
  // Blobs identical to the current index entry are already reported by the tree scan.
  const current = new Set();
  // Skipped when the working copy differs (modified/deleted unstaged): the tree scan then sees other content.
  // Only entries tagged H count: assume-unchanged (lowercase) and skip-worktree (S) files are not compared to the working copy.
  try {
    const dirty = new Set(git(['ls-files', '-m', '-d', '-z']).toString().split('\0'));
    for (const l of git(['ls-files', '-s', '-v', '-z']).toString().split('\0')) {
      const m = /^H \d+ ([0-9a-f]+) \d+\t([^]*)$/.exec(l);
      if (m && !dirty.has(m[2])) current.add(m[1]);
    }
  } catch { /* no index */ }
  const meta = git(['cat-file', '--batch-check=%(objecttype) %(objectname) %(objectsize)'], [...paths.keys()].join('\n') + '\n').toString();
  const wanted = [];
  for (const l of meta.split('\n')) {
    const [type, sha, size] = l.split(' ');
    if (type !== 'blob' || current.has(sha)) continue;
    const where = `${paths.get(sha)}@${sha.slice(0, 7)}`;
    if (+size > MAX_BYTES) { findings.push({ file: where, what: `file over 50 MB in git history (${Math.round(size / 1048576)} MB)` }); continue; }
    if (isEnvFile(paths.get(sha))) findings.push({ file: where, what: '.env file in git history' });
    if (+size <= MAX_TEXT) wanted.push({ sha, size: +size, where });
  }
  // One `git cat-file --batch` process per chunk (not per blob): process spawn dominates on Windows.
  for (let i = 0; i < wanted.length;) {
    let j = i, total = 0;
    while (j < wanted.length && (j === i || total + wanted[j].size < (1 << 26))) total += wanted[j++].size;
    const chunk = wanted.slice(i, j);
    i = j;
    const out = git(['cat-file', '--batch'], chunk.map((w) => w.sha).join('\n') + '\n');
    let pos = 0;
    for (const w of chunk) {
      pos = out.indexOf(10, pos) + 1;
      const buf = out.subarray(pos, pos + w.size);
      pos += w.size + 1;
      if (buf.subarray(0, 8192).includes(0)) continue;
      for (const f of findSecrets(buf.toString('utf8'))) findings.push({ file: w.where, line: f.line, what: `${f.what} (in git history)` });
    }
  }
  return findings;
}

function scanDir(dir) {
  const findings = [];
  for (const rel of listFiles(dir)) {
    const abs = path.join(dir, rel);
    let st;
    try { st = fs.statSync(abs); } catch { continue; }
    if (!st.isFile()) continue;
    if (st.size > MAX_BYTES) { findings.push({ file: rel, what: `file over 50 MB (${Math.round(st.size / 1048576)} MB)` }); continue; }
    if (isEnvFile(rel)) findings.push({ file: rel, what: '.env file not ignored by git' });
    if (st.size > MAX_TEXT) continue;
    const buf = fs.readFileSync(abs);
    if (buf.subarray(0, 8192).includes(0)) continue; // binary
    for (const f of findSecrets(buf.toString('utf8'))) findings.push({ file: rel, line: f.line, what: f.what });
  }
  return findings.concat(scanHistory(dir));
}

module.exports = { findSecrets, scanDir, scanHistory, isEnvFile, MAX_BYTES };

if (require.main === module) {
  const dir = process.argv[2];
  if (!dir) { console.error('usage: scan.js <dir>'); process.exit(2); }
  const findings = scanDir(path.resolve(dir));
  for (const f of findings) console.log(`${f.file}${f.line ? ':' + f.line : ''}: ${f.what}`);
  process.exit(findings.length ? 1 : 0);
}
