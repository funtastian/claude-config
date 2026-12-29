#!/usr/bin/env node
// Usage: node merge-gate.js <owner/repo> <pr> <issue> <lane: XS|S|M|L> [--dry-run]
// Squash-merges the PR only when every check below passes. Prints exactly one line:
//   MERGED <sha> | WOULD MERGE <sha> (dry run) | HOLD <reason>; <reason> | PENDING <reason> (run it again)
// Opt-in per repo: `.factory.json` on the default branch with {"autoMerge": true, "hold": [{"name": "...", "paths": ["dir/", "file"]}]}.
// It is read from the default branch, so a PR cannot loosen its own gate. Anything unreadable or unclear holds. gh api (REST) only.
const { execFileSync } = require('node:child_process');

const MAX_FILES = 3000; // GitHub lists at most this many files per PR
const XS_MAX_LINES = 10;
const POLL_MS = 20000;
const WAIT_MS = 8 * 60 * 1000; // below the 10-minute limit of one shell call

// Words of a path: "src/user_auth/LoginForm.ts" -> src user auth login form ts. Whole words only, so "cryptobot" is not "crypt".
const words = (p) => p.replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
const hasWord = (p, set) => words(p).some((w) => set.has(w));

const SECURITY_WORDS = new Set(['auth', 'authn', 'authz', 'oauth', 'login', 'security', 'secret', 'secrets', 'credential', 'credentials',
  'permission', 'permissions', 'password', 'passwords', 'jwt', 'encryption']);
const MIGRATION_WORDS = new Set(['migration', 'migrations', 'migrate', 'alembic', 'flyway', 'liquibase']);
const MANIFESTS = /(^|\/)(package(-lock)?\.json|npm-shrinkwrap\.json|yarn\.lock|pnpm-lock\.yaml|bun\.lockb?|pyproject\.toml|poetry\.lock|uv\.lock|pipfile(\.lock)?|setup\.(py|cfg)|[^/]*requirements[^/]*\.(txt|in|lock)|requirements\/[^/]+|pom\.xml|build\.gradle(\.kts)?|libs\.versions\.toml|gradle\.lockfile|go\.(mod|sum)|cargo\.(toml|lock)|gemfile(\.lock)?|composer\.(json|lock)|pubspec\.(yaml|lock)|[^/]+\.csproj)$/i;
const FACTORY = /(^|\/)(\.github|\.gitlab|\.circleci|\.claude|\.claude-plugin|\.husky)\/|(^|\/)(claude\.md|agents\.md|\.factory\.json|\.gitlab-ci\.yml|jenkinsfile|\.pre-commit-config\.yaml)$|^(roles|hooks)\//i;

const SECURITY_TEXT = /passw(or)?d|secret|credential|api[_-]?key|private[_-]?key|access[_-]?token|auth[_-]?token|bearer\s|\bjwt\b|\beval\s*\(/i;
const DATA_TEXT = /\b(drop|alter)\s+(table|column|database|schema|index)\b|\btruncate\s+(table\s+)?\w|\bdelete\s+from\b|\brmtree\s*\(|\bos\.(remove|unlink|rmdir)\s*\(|\.unlink\s*\(|\bfs\.(promises\.)?(rm|unlink|rmdir)(sync)?\s*\(|\bunlinksync\s*\(|\brmsync\s*\(|\bfiles\.delete|\bdeletemany\b|\bdeleteall\b/i;

const isRecord = (p) => p.startsWith('work/');
const isText = (p) => /\.(md|markdown|txt|rst|adoc)$/i.test(p);
const isTest = (p) => /(^|\/)(tests?|__tests__|spec|fixtures)\/|(^|\/)test_[^/]+$|[._-](test|spec)\.[^./]+$|(^|\/)conftest\.py$/i.test(p);
const changedLines = (patch) => patch.split('\n').filter((l) => /^[+-]/.test(l)).map((l) => l.slice(1)).join('\n');

function inPaths(file, paths) {
  return paths.some((p) => (p.endsWith('/') ? file.startsWith(p) : file === p));
}

// Reasons why this set of changed files needs the user; empty = low risk.
function holds(files, extra = []) {
  const hits = new Map();
  const add = (reason, file) => { if (!hits.has(reason)) hits.set(reason, file); };
  for (const f of files) {
    if (isRecord(f.filename) && (!f.previous_filename || isRecord(f.previous_filename))) continue;
    for (const p of [f.filename, f.previous_filename].filter(Boolean)) {
      if (FACTORY.test(p)) add('CI or factory rules', p);
      if (MANIFESTS.test(p)) add('dependencies', p);
      if (/(^|\/)\.env/i.test(p) || (!isText(p) && hasWord(p, SECURITY_WORDS))) add('auth, security or secrets', p);
      if (/\.sql$|(^|\/)schema\.prisma$/i.test(p) || (!isText(p) && hasWord(p, MIGRATION_WORDS))) add('database migration or data deletion', p);
      for (const h of extra) if (inPaths(p, h.paths)) add(h.name, p);
    }
    if (isText(f.filename) || isTest(f.filename)) continue; // content rules look at product code only
    if (f.patch === undefined) {
      const empty = f.changes === 0 && (f.status === 'renamed' || /(^|\/)(__init__\.py|\.gitkeep)$/.test(f.filename));
      if (!empty) add('a file GitHub shows no diff for', f.filename);
      continue;
    }
    const text = changedLines(f.patch);
    if (SECURITY_TEXT.test(text)) add('auth, security or secrets', f.filename);
    if (DATA_TEXT.test(text)) add('database migration or data deletion', f.filename);
  }
  return [...hits].map(([reason, file]) => `${reason} (${file})`);
}

function parseConfig(text) {
  const c = JSON.parse(text);
  const hold = c.hold === undefined ? [] : c.hold;
  const ok = Array.isArray(hold) && hold.every((h) => h && typeof h.name === 'string' && Array.isArray(h.paths) && h.paths.length > 0
    && h.paths.every((p) => typeof p === 'string' && p && !/[*?]/.test(p)));
  if (!ok) throw new Error('"hold" must be a list of {name, paths} (paths: "dir/" or an exact file, no wildcards)');
  return { autoMerge: c.autoMerge === true, hold };
}

// 'pass' | 'pending' | 'fail' for the check runs plus the commit status of one commit.
function ciState(runs, status) {
  if (runs.some((r) => r.status === 'completed' && !['success', 'neutral', 'skipped'].includes(r.conclusion))) return 'fail';
  if (status.total_count > 0 && ['failure', 'error'].includes(status.state)) return 'fail';
  if (runs.some((r) => r.status !== 'completed') || (status.total_count > 0 && status.state === 'pending')) return 'pending';
  return runs.some((r) => r.conclusion === 'success') || status.total_count > 0 ? 'pass' : 'none';
}

const defaultGh = (args) => execFileSync('gh', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] });
const defaultSleep = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

function evaluate(repo, pr, issue, lane, gh) {
  const get = (p) => JSON.parse(gh(['api', p]));
  const list = (p) => JSON.parse(gh(['api', '--paginate', '--slurp', p])).flat();
  const file = (path, ref) => {
    try {
      return Buffer.from(get(`repos/${repo}/contents/${path}?ref=${ref}`).content, 'base64').toString('utf8').replace(/\r\n/g, '\n');
    } catch (e) {
      if (/HTTP 404/.test(`${e.stderr || ''}${e.message}`)) return null;
      throw e;
    }
  };
  const ci = (sha) => ciState(
    JSON.parse(gh(['api', '--paginate', '--slurp', `repos/${repo}/commits/${sha}/check-runs?per_page=100`])).flatMap((p) => p.check_runs),
    get(`repos/${repo}/commits/${sha}/status`));

  const base = get(`repos/${repo}`).default_branch;
  const baseSha = get(`repos/${repo}/commits/${base}`).sha;
  const raw = file('.factory.json', baseSha);
  if (raw === null) return { hold: ['auto-merge is off in this repo (no .factory.json on the default branch)'] };
  let config;
  try { config = parseConfig(raw); } catch (e) { return { hold: [`.factory.json is invalid: ${e.message}`] }; }
  if (!config.autoMerge) return { hold: ['auto-merge is off in this repo (.factory.json)'] };

  const p = get(`repos/${repo}/pulls/${pr}`);
  const sha = p.head.sha;
  if (p.state !== 'open') return { hold: [`PR is ${p.merged ? 'already merged' : 'closed'}`] };
  const hold = [];
  if (p.draft) hold.push('PR is a draft');
  if (p.base.ref !== base) hold.push(`PR targets ${p.base.ref}, not ${base}`);
  if (!p.head.repo || p.head.repo.full_name !== p.base.repo.full_name) hold.push('PR comes from a fork');
  if (p.mergeable === false) hold.push('merge conflict');

  const files = list(`repos/${repo}/pulls/${pr}/files?per_page=100`);
  if (files.length !== p.changed_files || files.length >= MAX_FILES) hold.push('too many files to check');
  hold.push(...holds(files, config.hold));

  const work = `work/${issue}`;
  if (lane === 'XS') {
    const lines = files.filter((f) => !isRecord(f.filename)).reduce((n, f) => n + f.changes, 0);
    if (lines > XS_MAX_LINES) hold.push(`${lines} changed lines without a review (lane XS allows ${XS_MAX_LINES})`);
  } else {
    const verdict = (file(`${work}/review.md`, sha) || '').match(/^VERDICT:\s*(\S+)\s*$/m);
    if (!verdict || verdict[1] !== 'approve') hold.push('no approving review');
    else {
      const [last] = get(`repos/${repo}/commits?path=${work}/review.md&sha=${sha}&per_page=1`);
      const after = last.sha === sha ? [] : get(`repos/${repo}/compare/${last.sha}...${sha}`).files;
      // Only files the PR itself changes count: merging the default branch into the item branch brings in others, already on it.
      const own = new Set(files.map((f) => f.filename));
      const late = after.find((f) => own.has(f.filename) && !f.filename.startsWith(`${work}/`) && f.filename !== 'CONTEXT.md');
      if (after.length >= 300) hold.push('too many changes after the review to check'); // GitHub's limit for a comparison
      if (late) hold.push(`changed after the review (${late.filename})`);
    }
  }
  if (lane === 'M' || lane === 'L') {
    const status = (file(`${work}/test.md`, sha) || '').match(/^STATUS:\s*(\S+)\s*$/m);
    if (!status || status[1] !== 'pass') hold.push('no passing test.md');
    if (!/plan approved by user/.test(file(`${work}/status.md`, sha) || '')) hold.push('no plan approval in status.md');
  } else if (files.some((f) => f.filename === `${work}/plan.md`)) hold.push(`has a plan but was run as lane ${lane}`);

  const own = ci(sha);
  if (own === 'fail') hold.push('CI failed');
  if (ci(baseSha) === 'fail') hold.push(`CI is red on ${base}`);
  if (hold.length) return { hold, sha };
  if (own === 'pending') return { pending: 'CI is still running', sha };
  if (own === 'none') return { pending: 'no CI result yet', sha };
  if (p.mergeable !== true) return { pending: 'GitHub is still checking for conflicts', sha };
  return { sha };
}

function run(argv, { gh = defaultGh, sleep = defaultSleep, now = Date.now } = {}) {
  const dry = argv.includes('--dry-run');
  const [repo, pr, issue, lane] = argv.filter((a) => a !== '--dry-run');
  if (!/^[^/\s]+\/[^/\s]+$/.test(repo || '') || !/^\d+$/.test(pr || '') || !/^\d+$/.test(issue || '') || !/^(XS|S|M|L)$/.test(lane || '')) {
    throw new Error('usage: merge-gate.js <owner/repo> <pr> <issue> <XS|S|M|L> [--dry-run]');
  }
  const end = now() + WAIT_MS;
  let r = evaluate(repo, pr, issue, lane, gh);
  while (r.pending && !dry && now() + POLL_MS < end) {
    sleep(POLL_MS);
    r = evaluate(repo, pr, issue, lane, gh);
  }
  if (r.hold) return `HOLD ${r.hold.join('; ')}`;
  if (r.pending) return `PENDING ${r.pending}`;
  if (dry) return `WOULD MERGE ${r.sha}`;
  // sha: GitHub refuses the merge if the branch moved since it was checked.
  const m = JSON.parse(gh(['api', '-X', 'PUT', `repos/${repo}/pulls/${pr}/merge`, '-f', 'merge_method=squash', '-f', `sha=${r.sha}`]));
  if (!m.merged) throw new Error(`merge refused: ${m.message}`);
  return `MERGED ${m.sha}`;
}

module.exports = { holds, parseConfig, ciState, run };

if (require.main === module) {
  try {
    console.log(run(process.argv.slice(2)));
  } catch (e) {
    console.error(`${e.message}${e.stderr ? `\n${e.stderr}` : ''}`);
    process.exit(1);
  }
}
