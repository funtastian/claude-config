#!/usr/bin/env node
// Usage: node merge-gate.js <owner/repo> <pr> <issue> <lane: XS|S|M|T|L> [--dry-run]
// Squash-merges the PR only when every check below passes. Prints exactly one line:
//   MERGED <sha> | HOLD <reason>; <reason> | PENDING <reason> (run it again) | with --dry-run: WOULD MERGE <sha>, WOULD UPDATE <reason>
// Opt-in: `.kitchen.json` on the default branch, so a PR cannot loosen its own gate: {"autoMerge": true, "liveProof": false, "hold": [{"name": "...", "paths": ["dir/", "file"]}]}.
// Anything unclear holds. gh api (REST) only.
const { execFileSync } = require('node:child_process');

const MAX_FILES = 3000; // GitHub lists at most this many files per PR
const COMPARE_MAX = 300; // and at most this many per comparison
const XS_MAX_LINES = 10;
const MAX_UPDATES = 2; // branch updates per run
const POLL_MS = 20000;
const WAIT_MS = 8 * 60 * 1000; // below the 10-minute limit of one shell call

// Whole words only: "cryptobot" must not match "crypt".
const words = (p) => p.replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
const hasWord = (p, set) => words(p).some((w) => set.has(w));

const SECURITY_WORDS = new Set(['auth', 'authn', 'authz', 'oauth', 'login', 'security', 'secret', 'secrets', 'credential', 'credentials',
  'permission', 'permissions', 'password', 'passwords', 'jwt', 'encryption']);
const MIGRATION_WORDS = new Set(['migration', 'migrations', 'migrate', 'alembic', 'flyway', 'liquibase']);
const MANIFESTS = /(^|\/)(package(-lock)?\.json|npm-shrinkwrap\.json|yarn\.lock|pnpm-lock\.yaml|bun\.lockb?|pyproject\.toml|poetry\.lock|uv\.lock|pipfile(\.lock)?|setup\.(py|cfg)|[^/]*requirements[^/]*\.(txt|in|lock)|requirements\/[^/]+|pom\.xml|build\.gradle(\.kts)?|libs\.versions\.toml|gradle\.lockfile|go\.(mod|sum)|cargo\.(toml|lock)|gemfile(\.lock)?|composer\.(json|lock)|pubspec\.(yaml|lock)|[^/]+\.csproj)$/i;
const RULES = /(^|\/)(\.github|\.gitlab|\.circleci|\.claude|\.claude-plugin|\.husky)\/|(^|\/)(claude\.md|agents\.md|\.kitchen\.json|\.gitlab-ci\.yml|jenkinsfile|\.pre-commit-config\.yaml)$|^(roles|hooks)\//i;

const SECURITY_TEXT = /passw(or)?d|secret|credential|api[_-]?key|private[_-]?key|access[_-]?token|auth[_-]?token|bearer\s|\bjwt\b|\beval\s*\(/i;
const DATA_TEXT = /\b(drop|alter)\s+(table|column|database|schema|index)\b|\btruncate\s+(table\s+)?\w|\bdelete\s+from\b|\brmtree\s*\(|\bos\.(remove|unlink|rmdir)\s*\(|\.unlink\s*\(|\bfs\.(promises\.)?(rm|unlink|rmdir)(sync)?\s*\(|\bunlinksync\s*\(|\brmsync\s*\(|\bfiles\.delete|\bdeletemany\b|\bdeleteall\b/i;

const isRecord = (p) => p.startsWith('work/') || p.startsWith('.kitchen/log/');
const isText = (p) => /\.(md|markdown|txt|rst|adoc)$/i.test(p);
const isTest = (p) => /(^|\/)(tests?|__tests__|spec|fixtures)\/|(^|\/)test_[^/]+$|[._-](test|spec)\.[^./]+$|(^|\/)conftest\.py$/i.test(p);
const signedLines = (patch) => patch.split('\n').filter((l) => /^[+-]/.test(l));
const changedLines = (patch) => signedLines(patch).map((l) => l.slice(1)).join('\n');

// First file whose changed lines differ, or null. Context may move, so a review survives merging in the default branch.
function patchDiffers(reviewed, now, ignore) {
  const key = (f) => (f.patch === undefined ? `${f.status} ${f.sha}` : signedLines(f.patch).join('\n'));
  const index = (files) => new Map(files.filter((f) => !ignore(f.filename)).map((f) => [f.filename, key(f)]));
  const a = index(reviewed), b = index(now);
  return [...new Set([...a.keys(), ...b.keys()])].find((n) => a.get(n) !== b.get(n)) || null;
}

function inPaths(file, paths) {
  return paths.some((p) => (p.endsWith('/') ? file.startsWith(p) : file === p));
}

function holds(files, extra = []) {
  const hits = new Map();
  const add = (reason, file) => { if (!hits.has(reason)) hits.set(reason, file); };
  for (const f of files) {
    if (isRecord(f.filename) && (!f.previous_filename || isRecord(f.previous_filename))) continue;
    for (const p of [f.filename, f.previous_filename].filter(Boolean)) {
      if (RULES.test(p)) add('CI or kitchen rules', p);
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

// Only bug fixes and chores may merge by themselves.
function issueHolds(labels) {
  const has = (n) => labels.some((l) => l.name.toLowerCase() === n);
  if (has('story')) return ['new feature'];
  return has('bug') || has('chore') ? [] : ['the issue is not labeled bug or chore'];
}

function parseConfig(text) {
  const c = JSON.parse(text);
  const hold = c.hold === undefined ? [] : c.hold;
  const ok = Array.isArray(hold) && hold.every((h) => h && typeof h.name === 'string' && Array.isArray(h.paths) && h.paths.length > 0
    && h.paths.every((p) => typeof p === 'string' && p && !/[*?]/.test(p)));
  if (!ok) throw new Error('"hold" must be a list of {name, paths} (paths: "dir/" or an exact file, no wildcards)');
  return { autoMerge: c.autoMerge === true, liveProof: c.liveProof === true, hold };
}

function ciState(runs, status) {
  if (runs.some((r) => r.status === 'completed' && !['success', 'neutral', 'skipped'].includes(r.conclusion))) return 'fail';
  if (status.total_count > 0 && ['failure', 'error'].includes(status.state)) return 'fail';
  if (runs.some((r) => r.status !== 'completed') || (status.total_count > 0 && status.state === 'pending')) return 'pending';
  return runs.some((r) => r.conclusion === 'success') || status.total_count > 0 ? 'pass' : 'none';
}

const defaultGh = (args) => execFileSync('gh', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] });
const defaultSleep = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

function reader(repo, gh) {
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
  return { get, list, file, ci };
}

function evaluate(repo, pr, issue, lane, gh) {
  const { get, list, file, ci } = reader(repo, gh);
  const base = get(`repos/${repo}`).default_branch;
  const baseSha = get(`repos/${repo}/commits/${base}`).sha;
  const raw = file('.kitchen.json', baseSha);
  if (raw === null) return { hold: ['auto-merge is off in this repo (no .kitchen.json on the default branch)'] };
  let config;
  try { config = parseConfig(raw); } catch (e) { return { hold: [`.kitchen.json is invalid: ${e.message}`] }; }
  if (!config.autoMerge) return { hold: ['auto-merge is off in this repo (.kitchen.json)'] };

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
  if (!p.head.ref.startsWith(`${issue}-`)) hold.push(`branch ${p.head.ref} does not belong to #${issue}`);
  hold.push(...issueHolds(get(`repos/${repo}/issues/${issue}`).labels));

  const work = `work/${issue}`;
  if (lane === 'XS') {
    const lines = files.filter((f) => !isRecord(f.filename)).reduce((n, f) => n + f.changes, 0);
    if (lines > XS_MAX_LINES) hold.push(`${lines} changed lines without a review (lane XS allows ${XS_MAX_LINES})`);
  } else {
    const verdict = (file(`${work}/review.md`, sha) || '').match(/^VERDICT:\s*(\S+)\s*$/m);
    if (!verdict || verdict[1] !== 'approve') hold.push('no approving review');
    else {
      const [last] = get(`repos/${repo}/commits?path=${work}/review.md&sha=${sha}&per_page=1`);
      if (last.sha !== sha) {
        const reviewed = get(`repos/${repo}/compare/${baseSha}...${last.sha}`).files;
        const late = patchDiffers(reviewed, files, isRecord);
        if (reviewed.length >= COMPARE_MAX) hold.push('too many files to compare with the review');
        else if (late) hold.push(`changed after the review (${late})`);
      }
    }
  }
  if (lane === 'M' || lane === 'L') {
    const report = file(`${work}/test.md`, sha) || '';
    const status = report.match(/^STATUS:\s*(\S+)\s*$/m);
    if (!status || status[1] !== 'pass') hold.push('no passing test.md');
    if (config.liveProof && !/^LIVE:\s*(pass\s*$|n\/a\s+\S)/m.test(report)) hold.push('no proof from the running app in test.md');
  } else if (lane === 'T') { // no Tester looked at anything, so only text and tests pass
    const code = files.flatMap((f) => [f.filename, f.previous_filename]).find((n) => n && !isText(n) && !isTest(n) && !isRecord(n));
    if (code) hold.push(`lane T changes more than text (${code})`);
  } else if (files.some((f) => f.filename === `${work}/plan.md`)) hold.push(`has a plan but was run as lane ${lane}`);

  const own = ci(sha);
  if (own === 'fail') hold.push('CI failed');
  if (ci(baseSha) === 'fail') hold.push(`CI is red on ${base}`);
  if (hold.length) return { hold, sha };

  // Code that landed after the PR's CI run was never tested together with it.
  const { behind_by: behind, merge_base_commit: fork } = get(`repos/${repo}/compare/${baseSha}...${sha}`);
  if (behind > 0) {
    const landed = get(`repos/${repo}/compare/${fork.sha}...${baseSha}`).files;
    const code = landed.find((f) => !isRecord(f.filename) && !isText(f.filename));
    if (code || landed.length >= COMPARE_MAX) return { stale: `${base} has moved (${code ? code.filename : 'many files'})`, sha };
  }
  if (own === 'pending') return { pending: 'CI is still running', sha };
  if (own === 'none') return { pending: 'no CI result yet', sha };
  if (p.mergeable !== true) return { pending: 'GitHub is still checking for conflicts', sha };
  return { sha };
}

function run(argv, { gh = defaultGh, sleep = defaultSleep, now = Date.now } = {}) {
  const dry = argv.includes('--dry-run');
  const [repo, pr, issue, lane] = argv.filter((a) => a !== '--dry-run');
  if (!/^[^/\s]+\/[^/\s]+$/.test(repo || '') || !/^\d+$/.test(pr || '') || !/^\d+$/.test(issue || '') || !/^(XS|S|M|T|L)$/.test(lane || '')) {
    throw new Error('usage: merge-gate.js <owner/repo> <pr> <issue> <XS|S|M|T|L> [--dry-run]');
  }
  const end = now() + WAIT_MS;
  let r = evaluate(repo, pr, issue, lane, gh);
  let updates = 0, updated = null;
  while ((r.pending || r.stale) && !dry && now() + POLL_MS < end) {
    if (r.stale && r.sha !== updated) { // the same sha again: GitHub is still working on the update
      if (updates++ === MAX_UPDATES) return `PENDING ${r.stale}, again and again`;
      gh(['api', '-X', 'PUT', `repos/${repo}/pulls/${pr}/update-branch`, '-f', `expected_head_sha=${r.sha}`]);
      updated = r.sha;
    }
    sleep(POLL_MS);
    r = evaluate(repo, pr, issue, lane, gh);
  }
  if (r.stale) return dry ? `WOULD UPDATE ${r.stale}` : `PENDING ${r.stale}`;
  if (r.hold) return `HOLD ${r.hold.join('; ')}`;
  if (r.pending) return `PENDING ${r.pending}`;
  if (dry) return `WOULD MERGE ${r.sha}`;
  // sha: GitHub refuses the merge if the branch moved since it was checked.
  const m = JSON.parse(gh(['api', '-X', 'PUT', `repos/${repo}/pulls/${pr}/merge`, '-f', 'merge_method=squash', '-f', `sha=${r.sha}`]));
  if (!m.merged) throw new Error(`merge refused: ${m.message}`);
  return `MERGED ${m.sha}`;
}

module.exports = { holds, issueHolds, isRecord, isTest, parseConfig, ciState, reader, run };

if (require.main === module) {
  try {
    console.log(run(process.argv.slice(2)));
  } catch (e) {
    console.error(`${e.message}${e.stderr ? `\n${e.stderr}` : ''}`);
    process.exit(1);
  }
}
