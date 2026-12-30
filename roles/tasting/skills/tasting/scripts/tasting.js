#!/usr/bin/env node
// Usage: node tasting.js log <worktree> <issue>        writes .kitchen/log/<issue>.json from work/<issue>/
//        node tasting.js sweep <worktree> <issue>      deletes the work records of all other (finished) items; those with token counts and no log get one
//        node tasting.js rank <repo dir> <ref> <owner/repo>
// rank prints first: NOT DUE | NOTHING REPEATED | OPEN REVIEW | PAUSED | FIX <scorer> | UNDO <issue>
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const trace = require('./trace.js');

const SYMPTOMS = ['rework', 'overspend']; // scored, never picked: they do not name a cause
const JUDGED = ['redundant-test', 'missing-test', 'spec-gap', 'regression', 'unsafe', 'skipped-instructions', 'repeated-work', 'needless-step',
  'missing-context', 'wrong-assumption', 'scope-creep', 'bloat', 'tool-failure', 'flaky-check'];
const NOTED = ['escaped-bug', 'noise-issue'];
const EVERY = 10; // finished items per review
const REPEAT = 3; // items a scorer must fail
const LOOP_SHARE = 0.1; // of all tokens, for fixes and prompt tests
const BETTER = 0.7; // a fix must cut the failure rate at least to this share

const read = (f) => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8').replace(/\r\n/g, '\n') : '');

function parseTaste(text) {
  return [...text.matchAll(/^- ([a-z-]+) (pass|fail|insufficient)(?: (\w+) (int-[0-9a-f]+(?:, ?int-[0-9a-f]+)*): (.+))?$/gm)]
    .filter(([, scorer]) => JUDGED.includes(scorer))
    .map(([, scorer, verdict, role, ids, reason]) => ({ scorer, verdict, role, ids: ids ? ids.split(/, ?/) : [], reason: (reason || '').trim().slice(0, 200) }));
}

function itemLog(dir, issue, now, verdicts = []) {
  const status = read(path.join(dir, 'status.md'));
  const tokens = {};
  let devRounds = 0;
  for (const [, role, , k] of status.matchAll(/^- .*?\b(ba|explorer|architect|dev|tester|reviewer|taster|release|eval) round (\d+)\b[^\n]*?\b(\d+(?:\.\d+)?)K\b/gim)) {
    tokens[role.toLowerCase()] = (tokens[role.toLowerCase()] || 0) + Number(k);
  }
  for (const [, round] of status.matchAll(/^- .*?\bdev round (\d+)\b/gim)) devRounds = Math.max(devRounds, Number(round));
  const all = (re) => [...status.matchAll(re)].map((m) => m[1]);
  const scores = {};
  const set = (scorer, bad, extra = {}) => { scores[scorer] = bad.length ? { verdict: 'fail', ...extra, reason: bad.join(' / ').slice(0, 200) } : { verdict: 'pass' }; };
  for (const { scorer, ...v } of verdicts) scores[scorer] = v.verdict === 'fail' ? v : { verdict: v.verdict };
  set('blocker', all(/^- \S+ parked: (.+)$/gm));
  set('rework', devRounds > 1 ? [`${devRounds} dev rounds`] : []);
  set('overspend', all(/^- .*?\b(\w+ round \d+)\b.*OVER BUDGET(?!\?)/gm));
  for (const scorer of NOTED) set(scorer, all(new RegExp(`^- \\S+ bad ${scorer}: (.+)$`, 'gm')));
  const objected = all(/^- \S+ user objected: (.+)$/gm);
  if (objected.length) set('wrong-assumption', objected, { role: 'user' });
  const lane = (status.match(/\blane: *(XS|S|M|L)\b/) || [])[1] || null;
  const loop = read(path.join(dir, 'issue.md')).includes('<!-- kitchen-review');
  return { issue: Number(issue), date: now.toISOString(), lane, devRounds, tokens, ...(loop && { loop }), scores };
}

const logFile = (root, n) => path.join(root, '.kitchen', 'log', `${n}.json`);

function writeLog(root, n, extra = {}, now = new Date()) {
  const dir = path.join(root, 'work', String(n));
  const verdicts = parseTaste(read(path.join(dir, 'taste.md')));
  const log = { ...itemLog(dir, n, now, verdicts.length ? trace.label(root, n, verdicts) : []), ...extra };
  fs.mkdirSync(path.dirname(logFile(root, n)), { recursive: true });
  fs.writeFileSync(logFile(root, n), `${JSON.stringify(log, null, 1)}\n`);
  return log;
}

function sweep(root, current) {
  const work = path.join(root, 'work');
  const old = fs.existsSync(work) ? fs.readdirSync(work).filter((d) => /^\d+$/.test(d) && d !== String(current)) : [];
  for (const n of old) {
    if (!fs.existsSync(logFile(root, n)) && /\d+K\b/.test(read(path.join(work, n, 'status.md')))) writeLog(root, n, { backfill: true });
    fs.rmSync(path.join(work, n), { recursive: true });
  }
  return `${old.length} swept`;
}

const sum = (list) => list.reduce((a, b) => a + b, 0);
const spent = (l) => sum(Object.values(l.tokens));
const verdict = (l, scorer) => ((l.scores || {})[scorer] || {}).verdict;
const count = (logs, scorer) => ({ fail: logs.filter((l) => verdict(l, scorer) === 'fail').length, pass: logs.filter((l) => verdict(l, scorer) === 'pass').length });

// reviews: [{number, open, done, closedAt, items, type}], oldest first
function rank(logs, reviews) {
  const items = logs.filter((l) => !l.backfill).sort((a, b) => a.date.localeCompare(b.date));
  const open = reviews.find((r) => r.open);
  if (open) return { state: 'OPEN REVIEW', text: `#${open.number}` };
  const seen = new Set(reviews.flatMap((r) => r.items));
  const fresh = items.filter((l) => !seen.has(l.issue) && !l.loop);
  if (fresh.length < EVERY) return { state: 'NOT DUE', text: `${fresh.length}/${EVERY}` };

  const recent = items.slice(-3 * EVERY);
  const total = sum(recent.map(spent));
  const share = total ? sum(recent.filter((l) => l.loop).map(spent)) / total : 0;
  if (share > LOOP_SHARE) return { state: 'PAUSED', text: `fixes took ${Math.round(share * 100)}% of the tokens (limit ${LOOP_SHARE * 100}%)` };

  const last = reviews.filter((r) => r.done && r.type !== 'undo').pop();
  let lastFix = null;
  if (last && !reviews.some((r) => r.type === 'undo' && r.undoes === last.number)) {
    const before = items.filter((l) => last.items.includes(l.issue));
    const after = items.filter((l) => l.date > last.closedAt && !l.loop);
    if (before.length && after.length >= EVERY) {
      const [b, a] = [before, after].map((x) => { const c = count(x, last.type); return { ...c, all: c.pass + c.fail }; });
      if (b.all && a.all) {
        const better = a.fail / a.all <= BETTER * (b.fail / b.all);
        lastFix = { number: last.number, better, text: `#${last.number} ${last.type}: failed ${b.fail}/${b.all} → ${a.fail}/${a.all}, ${better ? 'better' : 'no better'}` };
      }
    }
  }

  const types = [...new Set(fresh.flatMap((l) => Object.keys(l.scores || {})))].map((type) => {
    const hits = fresh.filter((l) => verdict(l, type) === 'fail').map((l) => ({ issue: l.issue, ...l.scores[type] }));
    const { pass } = count(fresh, type);
    const judged = pass + hits.length;
    return { type, hits, judged, unclear: fresh.filter((l) => verdict(l, type) === 'insufficient').length, rate: judged ? pass / judged : 1 };
  }).filter((t) => t.hits.length || t.unclear).sort((a, b) => b.hits.length - a.hits.length || a.rate - b.rate);
  const top = types.find((t) => t.hits.length >= REPEAT && !SYMPTOMS.includes(t.type));
  const covered = fresh.map((l) => l.issue);
  const judging = total ? sum(recent.map((l) => l.tokens.taster || 0)) / total : 0;
  const base = { types, lastFix, share, judging };
  if (lastFix && !lastFix.better) return { ...base, state: 'UNDO', text: `#${lastFix.number}`, marker: { type: 'undo', undoes: lastFix.number, items: covered } };
  if (top) return { ...base, state: 'FIX', text: top.type, top, marker: { type: top.type, items: covered } };
  return { ...base, state: 'NOTHING REPEATED', text: `in ${fresh.length} items` };
}

function format(r) {
  const out = [`${r.state} ${r.text}`];
  if (!r.types) return out[0];
  out.push(...r.types.map((t) => `${t.type}: ${t.hits.length} of ${t.judged} failed, pass rate ${Math.round(t.rate * 100)}%${t.unclear ? `, ${t.unclear} insufficient` : ''}`));
  if (r.top) out.push(...r.top.hits.map((h) => `- #${h.issue}${h.role ? ` ${h.role}` : ''}: ${h.reason}${h.ids ? ` [${h.ids.map((i) => i.slice(0, 12)).join(' ')}]` : ''}`));
  if (r.lastFix) out.push(`last fix ${r.lastFix.text}`);
  out.push(`fixes took ${Math.round(r.share * 100)}% of the tokens, judging ${Math.round(r.judging * 100)}%`);
  if (r.marker) out.push(`<!-- kitchen-review ${JSON.stringify(r.marker)} -->`);
  return out.join('\n');
}

function parseReviews(issues) {
  return issues.filter((i) => !i.pull_request).flatMap((i) => {
    const m = (i.body || '').match(/<!-- kitchen-review (\{.*?\}) -->/);
    if (!m) return [];
    const { items, type, undoes } = JSON.parse(m[1]);
    return [{ number: i.number, open: i.state === 'open', done: i.state === 'closed' && i.state_reason === 'completed', closedAt: i.closed_at, items, type, undoes }];
  }).sort((a, b) => a.number - b.number);
}

const sh = (cmd, args) => execFileSync(cmd, args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });

function run(argv, exec = sh) {
  const [cmd, dir, x, repo] = argv;
  if ((cmd === 'log' || cmd === 'sweep') && dir && /^\d+$/.test(x || '')) {
    if (cmd === 'sweep') return sweep(dir, x);
    const l = writeLog(dir, x);
    return `logged #${l.issue}: ${spent(l)}K tokens, failed: ${Object.keys(l.scores).filter((s) => verdict(l, s) === 'fail').join(', ') || 'none'}`;
  }
  if (cmd === 'rank' && dir && x && /^[^/\s]+\/[^/\s]+$/.test(repo || '')) {
    const names = exec('git', ['-C', dir, 'ls-tree', '-r', '--name-only', x, '--', '.kitchen/log/']).split('\n').filter((n) => n.endsWith('.json'));
    const logs = names.map((n) => JSON.parse(exec('git', ['-C', dir, 'show', `${x}:${n}`])));
    const issues = JSON.parse(exec('gh', ['api', '--paginate', '--slurp', `repos/${repo}/issues?labels=kitchen-review&state=all&per_page=100`])).flat();
    return format(rank(logs, parseReviews(issues)));
  }
  throw new Error('usage: tasting.js log|sweep <worktree> <issue> | rank <repo dir> <ref> <owner/repo>');
}

module.exports = { JUDGED, SYMPTOMS, NOTED, parseTaste, itemLog, sweep, rank, format, parseReviews, run };

if (require.main === module) {
  try {
    console.log(run(process.argv.slice(2)));
  } catch (e) {
    console.error(`${e.message}${e.stderr ? `\n${e.stderr}` : ''}`);
    process.exit(1);
  }
}
