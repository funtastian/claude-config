#!/usr/bin/env node
// Usage: node tasting.js log <worktree> <issue>        writes .kitchen/log/<issue>.json from work/<issue>/
//        node tasting.js sweep <worktree> <issue>      deletes the work records of all other (finished) items; those with token counts and no log get one
//        node tasting.js rank <repo dir> <ref> <owner/repo>
// rank prints first: NOT DUE | NOTHING REPEATED | OPEN REVIEW | PAUSED | FIX <type> | UNDO <issue>
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const SYMPTOMS = ['rework', 'overspend']; // counted, never picked: they do not name a cause
const TYPES = [...SYMPTOMS, 'blocker', 'missing-test', 'spec-gap', 'regression', 'unsafe', 'redundant-test', 'repeated-work', 'needless-step', 'missing-context', 'wrong-assumption',
  'scope-creep', 'bloat', 'tool-failure', 'flaky-check', 'escaped-bug', 'noise-issue'];
const COST = { small: 1, medium: 3, large: 8 };
const EVERY = 10; // finished items per review
const REPEAT = 3; // items a type must hit
const LOOP_SHARE = 0.1; // of all tokens
const BETTER = 0.7; // a fix must cut the rate at least to this share

const PHASES = { plan: 'ba', explore: 'explorer', design: 'architect', implement: 'dev', test: 'tester', review: 'reviewer' };
const read = (f) => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8').replace(/\r\n/g, '\n') : '');

function frictionLines(text, role) {
  return [...text.matchAll(/^- (?:\S+ friction )?([a-z-]+) \((small|medium|large)\): (.+)$/gm)]
    .map(([, type, cost, note]) => ({ type: TYPES.includes(type) ? type : 'other', cost, role, note: note.trim().slice(0, 200) }));
}

const section = (text, name) => (text.match(new RegExp(`^## ${name}\\n([\\s\\S]*?)(?=^## |(?![\\s\\S]))`, 'm')) || ['', ''])[1];

function itemLog(dir, issue, now) {
  const status = read(path.join(dir, 'status.md'));
  const tokens = {};
  let devRounds = 0;
  for (const [, role, round, k] of status.matchAll(/^- .*?\b(ba|explorer|architect|dev|tester|reviewer|release|eval) round (\d+)\b[^\n]*?\b(\d+(?:\.\d+)?)K\b/gim)) {
    tokens[role.toLowerCase()] = (tokens[role.toLowerCase()] || 0) + Number(k);
  }
  for (const [, round] of status.matchAll(/^- .*?\bdev round (\d+)\b/gim)) devRounds = Math.max(devRounds, Number(round));
  const friction = Object.entries(PHASES).flatMap(([f, role]) => frictionLines(section(read(path.join(dir, `${f}.md`)), 'Friction'), role));
  friction.push(...frictionLines([...status.matchAll(/^- \S+ friction .+$/gm)].join('\n'), 'sm'));
  if (devRounds > 1) friction.push({ type: 'rework', cost: devRounds > 2 ? 'large' : 'medium', role: 'sm', note: `${devRounds} dev rounds` });
  for (const [, why] of status.matchAll(/^- \S+ parked: (.+)$/gm)) friction.push({ type: 'blocker', cost: 'large', role: 'sm', note: why.slice(0, 200) });
  for (const [, words] of status.matchAll(/^- \S+ user objected: (.+)$/gm)) friction.push({ type: 'wrong-assumption', cost: 'medium', role: 'sm', note: words.slice(0, 200) });
  for (const [, role] of status.matchAll(/^- .*?\b(\w+) round \d+\b.*OVER BUDGET(?!\?)/gm)) friction.push({ type: 'overspend', cost: 'small', role: role.toLowerCase(), note: 'over budget' });
  const lane = (status.match(/\blane: *(XS|S|M|L)\b/) || [])[1] || null;
  const loop = read(path.join(dir, 'issue.md')).includes('<!-- kitchen-review');
  return { issue: Number(issue), date: now.toISOString(), lane, devRounds, tokens, ...(loop && { loop }), friction };
}

const logFile = (root, n) => path.join(root, '.kitchen', 'log', `${n}.json`);

function writeLog(root, n, extra = {}, now = new Date()) {
  const log = { ...itemLog(path.join(root, 'work', String(n)), n, now), ...extra };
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
const has = (l, type) => l.friction.some((f) => f.type === type);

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
  if (share > LOOP_SHARE) return { state: 'PAUSED', text: `improving took ${Math.round(share * 100)}% of the tokens (limit ${LOOP_SHARE * 100}%)` };

  const last = reviews.filter((r) => r.done && r.type !== 'undo').pop();
  let lastFix = null;
  if (last && !reviews.some((r) => r.type === 'undo' && r.undoes === last.number)) {
    const before = items.filter((l) => last.items.includes(l.issue));
    const after = items.filter((l) => l.date > last.closedAt && !l.loop);
    if (before.length && after.length >= EVERY) {
      const [b, a] = [before, after].map((x) => x.filter((l) => has(l, last.type)).length);
      const better = a / after.length <= BETTER * (b / before.length);
      lastFix = { number: last.number, better, text: `#${last.number} ${last.type}: ${b}/${before.length} → ${a}/${after.length} items, ${better ? 'better' : 'no better'}` };
    }
  }

  const types = [...new Set(fresh.flatMap((l) => l.friction.map((f) => f.type)))].filter((t) => t !== 'other').map((type) => {
    const hits = fresh.filter((l) => has(l, type)).map((l) => {
      const worst = l.friction.filter((f) => f.type === type).sort((a, b) => COST[b.cost] - COST[a.cost])[0]; // one per item: a chatty role adds no weight
      return { issue: l.issue, ...worst };
    });
    return { type, hits, score: sum(hits.map((h) => COST[h.cost])) };
  }).sort((a, b) => b.score - a.score || b.hits.length - a.hits.length);
  const top = types.find((t) => t.hits.length >= REPEAT && !SYMPTOMS.includes(t.type));
  const covered = fresh.map((l) => l.issue);
  const base = { types, fresh: fresh.length, lastFix, share };
  if (lastFix && !lastFix.better) return { ...base, state: 'UNDO', text: `#${lastFix.number}`, marker: { type: 'undo', undoes: lastFix.number, items: covered } };
  if (top) return { ...base, state: 'FIX', text: top.type, top, marker: { type: top.type, items: covered } };
  return { ...base, state: 'NOTHING REPEATED', text: `in ${fresh.length} items` };
}

function format(r) {
  const out = [`${r.state} ${r.text}`];
  if (!r.types) return out[0];
  out.push(...r.types.map((t) => `${t.type}: score ${t.score}, ${t.hits.length}/${r.fresh} items`));
  if (r.top) out.push(...r.top.hits.map((h) => `- #${h.issue} ${h.role} (${h.cost}): ${h.note}`));
  if (r.lastFix) out.push(`last fix ${r.lastFix.text}`);
  out.push(`improving took ${Math.round(r.share * 100)}% of the tokens`);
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
    return `logged #${l.issue}: ${spent(l)}K tokens, ${l.friction.length} friction`;
  }
  if (cmd === 'rank' && dir && x && /^[^/\s]+\/[^/\s]+$/.test(repo || '')) {
    const names = exec('git', ['-C', dir, 'ls-tree', '-r', '--name-only', x, '--', '.kitchen/log/']).split('\n').filter((n) => n.endsWith('.json'));
    const logs = names.map((n) => JSON.parse(exec('git', ['-C', dir, 'show', `${x}:${n}`])));
    const issues = JSON.parse(exec('gh', ['api', '--paginate', '--slurp', `repos/${repo}/issues?labels=kitchen-review&state=all&per_page=100`])).flat();
    return format(rank(logs, parseReviews(issues)));
  }
  throw new Error('usage: tasting.js log|sweep <worktree> <issue> | rank <repo dir> <ref> <owner/repo>');
}

module.exports = { TYPES, SYMPTOMS, itemLog, sweep, rank, format, parseReviews, run };

if (require.main === module) {
  try {
    console.log(run(process.argv.slice(2)));
  } catch (e) {
    console.error(`${e.message}${e.stderr ? `\n${e.stderr}` : ''}`);
    process.exit(1);
  }
}
