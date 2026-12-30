#!/usr/bin/env node
// Usage: node pr-triage.js <owner/repo> [pr] [--dry-run]
// Sets one state label (the defaults of mattpocock/skills triage) and one comment per open PR; prints one line each, the user's first. Never merges or closes. gh api (REST) only.
const { execFileSync } = require('node:child_process');
const { holds, issueHolds, isRecord, parseConfig, reader } = require('./merge-gate.js');

const MARK = '<!-- roles:triage -->';
const LABEL = { 'needs-you': 'ready-for-human', 'needs-fix': 'ready-for-agent', waiting: 'needs-triage', 'auto-merge': 'ready-for-agent' };
const USER_ONLY = ['needs-info', 'wontfix']; // never set or overruled here
const TRUSTED = ['OWNER', 'MEMBER', 'COLLABORATOR'];
// In print order.
const NEXT = {
  'needs-you': 'Waits for you: read it and merge or close it.',
  'needs-fix': 'Needs a fix before anyone should review it.',
  waiting: 'Waits for CI or for its author.',
  'auto-merge': 'Low risk: the merge gate merges it once every check passes.',
};

// issueLabels: null when the branch names no issue.
function classify({ pr, files, ci, config, issueLabels }) {
  const why = holds(files, config.hold);
  why.push(...(issueLabels ? issueHolds(issueLabels) : ['no issue number in the branch name']));
  if (files.length !== pr.changed_files) why.push('too many files to check');
  const outside = !pr.head.repo || pr.head.repo.full_name !== pr.base.repo.full_name;
  if (outside) why.push('comes from a fork');
  const risk = why.length ? 'high' : 'low';
  const problems = [];
  if (ci === 'fail') problems.push('CI failed');
  if (pr.mergeable === false) problems.push('merge conflict');
  let next = 'auto-merge';
  if (problems.length) next = 'needs-fix';
  else if (pr.draft) { next = 'waiting'; problems.push('draft'); }
  else if (ci === 'pending') { next = 'waiting'; problems.push('CI is running'); }
  else if (risk === 'high') next = 'needs-you';
  else if (!config.autoMerge) { next = 'needs-you'; problems.push('auto-merge is off in this repo'); }
  const lines = files.filter((f) => !isRecord(f.filename)).reduce((n, f) => n + f.changes, 0);
  return { risk, next, why, problems, lines, outside };
}

const comment = (t) => [`**Triage: ${t.risk} risk.** ${NEXT[t.next]}`, '',
  ...t.why.map((w) => `- Held: ${w}`), ...t.problems.map((p) => `- ${p}`), `- ${t.lines} changed lines without work records`, '', MARK].join('\n');

const defaultGh = (args) => execFileSync('gh', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] });

function run(argv, gh = defaultGh) {
  const dry = argv.includes('--dry-run');
  const [repo, only] = argv.filter((a) => a !== '--dry-run');
  if (!/^[^/\s]+\/[^/\s]+$/.test(repo || '') || (only && !/^\d+$/.test(only))) throw new Error('usage: pr-triage.js <owner/repo> [pr] [--dry-run]');
  const { get, list, file, ci } = reader(repo, gh);
  const raw = file('.kitchen.json', get(`repos/${repo}`).default_branch);
  const config = raw === null ? { autoMerge: false, hold: [] } : parseConfig(raw);
  const numbers = only ? [Number(only)] : list(`repos/${repo}/pulls?state=open&per_page=100`).map((p) => p.number);
  const rows = [];
  for (const n of numbers) {
    const pr = get(`repos/${repo}/pulls/${n}`); // the list has no mergeable or changed_files
    if (pr.state !== 'open') continue;
    const issue = (pr.head.ref.match(/^(\d+)-/) || [])[1];
    const issueLabels = issue ? get(`repos/${repo}/issues/${issue}`).labels : null;
    const t = classify({ pr, issueLabels, files: list(`repos/${repo}/pulls/${n}/files?per_page=100`), ci: ci(pr.head.sha), config });
    rows.push({ n, title: pr.title, ...t });
    if (dry) continue;
    const want = LABEL[t.next];
    const have = pr.labels.map((l) => l.name);
    if (have.some((l) => USER_ONLY.includes(l))) continue;
    for (const old of have.filter((l) => Object.values(LABEL).includes(l) && l !== want)) gh(['api', '-X', 'DELETE', `repos/${repo}/issues/${n}/labels/${old}`]);
    if (!have.includes(want)) gh(['api', `repos/${repo}/issues/${n}/labels`, '-f', `labels[]=${want}`]);
    if (t.outside) continue; // no automatic comments on other people's PRs
    const body = comment(t);
    const mine = list(`repos/${repo}/issues/${n}/comments?per_page=100`).find((c) => c.body.includes(MARK) && TRUSTED.includes(c.author_association));
    if (!mine) gh(['api', `repos/${repo}/issues/${n}/comments`, '-f', `body=${body}`]);
    else if (!mine.body.replace(/\r\n/g, '\n').startsWith(body)) // GitHub apps may append a footer
      gh(['api', '-X', 'PATCH', `repos/${repo}/issues/comments/${mine.id}`, '-f', `body=${body}`]);
  }
  const order = Object.keys(NEXT);
  rows.sort((a, b) => order.indexOf(a.next) - order.indexOf(b.next) || a.lines - b.lines);
  return rows.length ? rows.map((r) => `${r.next} #${r.n} ${r.risk} risk, ${r.lines} lines — ${r.title}${[...r.why, ...r.problems].map((x) => ` | ${x}`).join('')}`).join('\n') : 'NO OPEN PRS';
}

module.exports = { classify, comment, run };

if (require.main === module) {
  try {
    console.log(run(process.argv.slice(2)));
  } catch (e) {
    console.error(`${e.message}${e.stderr ? `\n${e.stderr}` : ''}`);
    process.exit(1);
  }
}
