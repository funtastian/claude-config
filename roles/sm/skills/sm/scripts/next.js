#!/usr/bin/env node
// Usage: node next.js <owner/repo> [unattended]  (unattended also skips human-step items, and issues without `ready` that the kitchen or an outsider opened)
// Prints the next issue to work on, or exactly "BACKLOG EMPTY". GitHub access: gh api (REST) only.
const { execFileSync } = require('node:child_process');

const SKIP = ['blocked', 'needs-you', 'in-progress', 'epic'];
const TRUSTED = ['OWNER', 'MEMBER', 'COLLABORATOR'];
const TYPES = ['bug', 'story', 'chore'];

const names = (issue) => issue.labels.map((l) => (typeof l === 'string' ? l : l.name).toLowerCase());
const rank = (list, prefix) => {
  const hit = list.find((n) => n.startsWith(prefix));
  const v = hit ? Number(hit.slice(prefix.length)) : NaN;
  return Number.isFinite(v) ? v : 3;
};

function blockers(body) {
  const out = [];
  // Only a `#n` list directly after "Blocked by": `#3`, `#3, #4`, `#3, #4 and #5`.
  const list = /\bblocked by:?\s+(#\d+(?:\s*,\s*(?:and\s+)?#\d+|\s+and\s+#\d+)*)/gi;
  for (const m of (body || '').matchAll(list)) for (const n of m[1].matchAll(/#(\d+)/g)) out.push(Number(n[1]));
  return out;
}

function pickNext(issues, unattended = false) {
  const open = new Set(issues.filter((i) => !i.pull_request).map((i) => i.number));
  const eligible = issues.filter((i) => {
    if (i.pull_request) return false;
    // `approved` is the user's yes to the recommendations of a parked item, so it lifts `needs-you` (and nothing else).
    const approved = names(i).includes('approved');
    if (names(i).some((n) => SKIP.includes(n) && !(approved && n === 'needs-you'))) return false;
    if (unattended && names(i).includes('human-step')) return false;
    // Anyone can open an issue in a public repo; only collaborators can label it.
    if (unattended && i.author_association && !TRUSTED.includes(i.author_association) && !names(i).includes('ready')) return false;
    // The kitchen must not feed itself. Issues it filed before `from-kitchen` existed are known by their text.
    if (unattended && !approved && !names(i).includes('ready') && (names(i).includes('from-kitchen') || /^Found while working on #\d+/m.test(i.body || ''))) return false;
    return !blockers(i.body).some((n) => n !== i.number && open.has(n));
  });
  const key = (i) => {
    const l = names(i);
    const bug = l.includes('bug');
    return [bug ? 0 : 1, bug ? rank(l, 'sev:') : 0, rank(l, 'prio:'), Date.parse(i.created_at)];
  };
  eligible.sort((a, b) => {
    const ka = key(a), kb = key(b);
    for (let n = 0; n < ka.length; n++) if (ka[n] !== kb[n]) return ka[n] - kb[n];
    return 0;
  });
  return eligible[0] || null;
}

function formatIssue(issue) {
  const l = names(issue);
  const type = l.find((n) => TYPES.includes(n)) || 'issue';
  const tags = l.filter((n) => /^(sev|prio):\d$/.test(n));
  return [`#${issue.number}`, type, ...tags].join(' ') + ` — ${issue.title}`;
}

const defaultGh = (args) => execFileSync('gh', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });

function run(argv, gh = defaultGh) {
  const repo = argv[0];
  if (!repo) throw new Error('usage: next.js <owner/repo> [unattended]');
  const raw = gh(['api', '--paginate', '--slurp', `repos/${repo}/issues?state=open&per_page=100`]);
  const issues = JSON.parse(raw).flat();
  const picked = pickNext(issues, argv[1] === 'unattended');
  return picked ? formatIssue(picked) : 'BACKLOG EMPTY';
}

module.exports = { pickNext, formatIssue, run };

if (require.main === module) {
  try {
    console.log(run(process.argv.slice(2)));
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
}
