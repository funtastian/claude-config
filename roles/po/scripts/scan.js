#!/usr/bin/env node
// Usage: node scan.js <dir>
// Pre-push scan: prints files over 50 MB and likely secrets as <path>[:line]: <what>; exits 1 if any.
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
  ['API key', /\bsk-[A-Za-z0-9]{20,}/],
  ['AWS access key', /\bAKIA[0-9A-Z]{16}\b/],
  ['password assignment', /\b(?:password|passwd|secret|api[_-]?key)\s*[=:]\s*["']?(?!process\.|os\.|ENV|getenv)[^\s"'$<>{}()\[\]]{6,}/i],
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
  return findings;
}

module.exports = { findSecrets, scanDir, isEnvFile, MAX_BYTES };

if (require.main === module) {
  const dir = process.argv[2];
  if (!dir) { console.error('usage: scan.js <dir>'); process.exit(2); }
  const findings = scanDir(path.resolve(dir));
  for (const f of findings) console.log(`${f.file}${f.line ? ':' + f.line : ''}: ${f.what}`);
  process.exit(findings.length ? 1 : 0);
}
