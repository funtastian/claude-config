#!/usr/bin/env node
// Usage: node tasting.js save <worktree> <issue>     saves a finished item's trace to claude-home (the conductor does this by itself)
//        node tasting.js todo                        JUDGE <k> of <all> | NOTHING TO JUDGE; then HOME <dir> and one ITEM <dir> per line
//        node tasting.js judged <item dir> <tokens in K>
//        node tasting.js rank <home>                 OPEN FIX | UNDO | NOT DUE | PAUSED | NOTHING REPEATED | FIX <scorer>
//        node tasting.js clone <home> <owner/repo>   a fresh clone on its own branch, for the fix
//        node tasting.js deliver <home> <clone> <tokens in K> <title> <body file>
//        node tasting.js undo <home>                 opens the PR that reverts the fix rank named
//        node tasting.js close <home>                deletes the temporary clones
const fs = require('node:fs');
const path = require('node:path');
const deliver = require('./deliver.js');
const store = require('./store.js');
const trace = require('./trace.js');

const SYMPTOMS = ['rework', 'overspend']; // scored, never picked: they do not name a cause
const JUDGED = ['redundant-test', 'missing-test', 'spec-gap', 'regression', 'unsafe', 'skipped-instructions', 'repeated-work', 'needless-step',
  'missing-context', 'wrong-assumption', 'scope-creep', 'bloat', 'tool-failure', 'flaky-check'];
const SERIOUS = ['unsafe', 'regression', 'escaped-bug']; // picked before all others, and after fewer fails
const NOTED = ['escaped-bug', 'noise-issue'];
const EVERY = 10; // judged items per fix, and per check of a fix
const needed = (type) => (SERIOUS.includes(type) ? 2 : 3); // items a scorer must fail
const LOOP_SHARE = 0.1; // of all tokens, for fixes and prompt tests
const MIN_FIX = 60; // K tokens a fix needs at least
const BETTER = 0.7; // a fix must cut the failure rate at least to this share
const JUDGE_MAX = 10; // items judged per run, so that a backlog cannot eat a usage window

const read = (f) => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8').replace(/\r\n/g, '\n') : '');
const sum = (list) => list.reduce((a, b) => a + b, 0);
const kilo = (t) => (Number(t) >= 1000 ? Math.round(t / 100) / 10 : Number(t)); // the harness reports plain tokens; 1000K is no dispatch

function parseTaste(text) {
  return [...text.matchAll(/^- ([a-z-]+) (pass|fail|insufficient)(?: (\w+) (int-[0-9a-f]+(?:, ?int-[0-9a-f]+)*): (.+))?$/gm)]
    .filter(([, scorer]) => JUDGED.includes(scorer))
    .map(([, scorer, verdict, role, ids, reason]) => ({ scorer, verdict, role, ids: ids ? ids.split(/, ?/) : [], reason: (reason || '').trim().slice(0, 200) }));
}

// A fail must point at entries that are in the trace; an unanswered scorer is insufficient.
function check(verdicts, traceText) {
  const known = new Set([...traceText.matchAll(/^\[(int-[0-9a-f]{8})\]/gm)].map((m) => m[1]));
  return Object.fromEntries(JUDGED.map((scorer) => {
    const v = verdicts.find((x) => x.scorer === scorer) || { verdict: 'insufficient', ids: [] };
    if (v.verdict !== 'fail') return [scorer, { verdict: v.verdict }];
    const ids = v.ids.map((i) => i.slice(0, 12));
    const ok = ids.length && ids.every((i) => known.has(i));
    return [scorer, { verdict: ok ? 'fail' : 'insufficient', role: v.role, ids: ids.filter((i) => known.has(i)), reason: trace.mask(ok ? v.reason : `no such trace entry: ${v.reason}`) }];
  }));
}

// What the script can score by itself comes from status.md.
function itemLog(dir, issue, now) {
  const status = read(path.join(dir, 'status.md'));
  const tokens = {};
  let devRounds = 0;
  for (const [, role, , k] of status.matchAll(/^- .*?\b(ba|explorer|architect|dev|tester|reviewer|release) round (\d+)\b[^\n]*?\b(\d+(?:\.\d+)?)K\b/gim)) {
    tokens[role.toLowerCase()] = (tokens[role.toLowerCase()] || 0) + Number(k);
  }
  for (const [, round] of status.matchAll(/^- .*?\bdev round (\d+)\b/gim)) devRounds = Math.max(devRounds, Number(round));
  const all = (re) => [...status.matchAll(re)].map((m) => m[1]);
  const scores = {};
  const set = (scorer, bad, extra = {}) => { scores[scorer] = bad.length ? { verdict: 'fail', ...extra, reason: trace.mask(bad.join(' / ')).slice(0, 200) } : { verdict: 'pass' }; };
  const overBudget = all(/^- .*?\b(\w+ round \d+)\b.*OVER BUDGET(?!\?)/gm);
  set('blocker', all(/^- \S+ parked: (.+)$/gm));
  set('rework', devRounds > 1 ? [`${devRounds} dev rounds`] : []);
  set('overspend', overBudget);
  for (const scorer of NOTED) set(scorer, all(new RegExp(`^- \\S+ bad ${scorer}: (.+)$`, 'gm')));
  const objected = all(/^- \S+ user objected: (.+)$/gm);
  if (objected.length) set('wrong-assumption', objected, { role: 'user' });
  const head = (re) => (status.match(re) || [])[1] || null;
  return { log: { issue: Number(issue), date: now.toISOString(), lane: head(/\blane: *(XS|S|M|T|L)\b/), devRounds, tokens, overBudget }, scores, repo: head(/^repo: *(\S+)/m), base: head(/\bbase: *(\S+)/) };
}

const logFile = (root, n) => path.join(root, '.kitchen', 'log', `${n}.json`);
function writeLog(root, n, extra = {}, now = new Date()) {
  const { log } = itemLog(path.join(root, 'work', String(n)), n, now);
  store.put(logFile(root, n), { ...log, ...extra });
}

function sweep(root, current) {
  const work = path.join(root, 'work');
  const old = fs.existsSync(work) ? fs.readdirSync(work).filter((d) => /^\d+$/.test(d) && d !== String(current)) : [];
  for (const n of old) {
    if (!fs.existsSync(logFile(root, n)) && /\d+K\b/.test(read(path.join(work, n, 'status.md')))) writeLog(root, n, { backfill: true });
    fs.rmSync(path.join(work, n), { recursive: true });
  }
}

function save(wt, n, io) {
  const { log, ...rest } = itemLog(path.join(wt, 'work', String(n)), n, new Date());
  return log.lane === 'XS' ? '' : store.save(wt, n, { ...log, ...rest }, io); // XS runs no role
}

const verdict = (i, scorer) => ((i.scores || {})[scorer] || {}).verdict;
const count = (items, scorer) => ({ fail: items.filter((i) => verdict(i, scorer) === 'fail').length, pass: items.filter((i) => verdict(i, scorer) === 'pass').length });
const PLUGIN = `${store.OWNER}/claude-config`;

// items: store.items(). fixes: [{type, repo, pr, items, tokens, date, undoes, open, mergedAt}], oldest first.
function rank(all, fixes) {
  const open = fixes.find((f) => f.open);
  if (open) return { state: 'OPEN FIX', text: `${open.repo}#${open.pr}` };
  const items = all.filter((i) => i.judged);

  const recent = items.slice(-3 * EVERY);
  const judging = sum(recent.map((i) => i.judge));
  const fixing = recent.length ? sum(fixes.filter((f) => f.date >= recent[0].date).map((f) => f.tokens)) : 0;
  const total = sum(recent.flatMap((i) => Object.values(i.tokens))) + judging + fixing;
  const room = Math.floor((LOOP_SHARE * total - fixing) / (1 - LOOP_SHARE)); // what a fix may cost and still stay under the share
  const base = { fixing: total ? fixing / total : 0, judging: total ? judging / total : 0, room };

  const last = fixes.filter((f) => f.mergedAt && f.type !== 'undo').pop();
  if (last && !fixes.some((f) => f.undoes === last.pr && f.repo === last.repo)) {
    const reach = items.filter((i) => last.repo === PLUGIN || i.repo === last.repo);
    const before = count(reach.filter((i) => last.items.includes(i.key)), last.type);
    const after = reach.filter((i) => i.date > last.mergedAt);
    const now = count(after, last.type);
    const [b, a] = [before, now].map((c) => c.fail / (c.fail + c.pass));
    if (after.length >= EVERY && !Number.isNaN(a) && !Number.isNaN(b)) {
      const better = a <= BETTER * b;
      const text = `${last.repo}#${last.pr} ${last.type}: pass rate ${pct(1 - b)} → ${pct(1 - a)} (${before.fail + before.pass} and ${now.fail + now.pass} items), ${better ? 'better' : 'no better'}`;
      base.lastFix = text;
      if (!better) return { ...base, state: 'UNDO', text: `${last.repo}#${last.pr}`, next: { type: 'undo', undoes: last.pr, repo: last.repo, sha: last.sha, items: [], text } };
    }
  }

  const covered = new Set(fixes.flatMap((f) => f.items));
  const merged = last ? last.mergedAt : ''; // what was cooked before the last fix says nothing about the kitchen of now
  const fresh = items.filter((i) => !covered.has(i.key) && i.date > merged);
  if (fresh.length < EVERY) return { ...base, state: 'NOT DUE', text: `${fresh.length}/${EVERY}` };
  const types = [...new Set(fresh.flatMap((i) => Object.keys(i.scores)))].map((type) => {
    const hits = fresh.filter((i) => verdict(i, type) === 'fail').map((i) => ({ dir: i.dir, key: i.key, ...i.scores[type] }));
    const { pass } = count(fresh, type);
    return { type, hits, judged: pass + hits.length, unclear: fresh.filter((i) => verdict(i, type) === 'insufficient').length, rate: pass + hits.length ? pass / (pass + hits.length) : 1 };
  }).filter((t) => t.hits.length).sort((a, b) => b.hits.length - a.hits.length || a.rate - b.rate);
  const due = types.filter((t) => t.hits.length >= needed(t.type) && !SYMPTOMS.includes(t.type));
  const top = due.find((t) => SERIOUS.includes(t.type)) || due[0];
  if (!top) return { ...base, types, state: 'NOTHING REPEATED', text: `in ${fresh.length} items` };
  if (room < MIN_FIX) return { ...base, types, state: 'PAUSED', text: `fixes may take ${pct(LOOP_SHARE)} of all tokens; that leaves ${Math.max(0, room)}K, a fix needs about ${MIN_FIX}K` };
  return { ...base, types, top, state: 'FIX', text: top.type, next: { type: top.type, items: fresh.map((i) => i.key), room } };
}

const pct = (x) => `${Math.round(x * 100)}%`;
function format(r) {
  const out = [`${r.state} ${r.text}`];
  if (r.top) out.push(`budget ${r.room}K for the fix and its prompt tests`, `plugin ${PLUGIN}`, `needed ${needed(r.top.type)}`, ...r.top.hits.map((h) => `- ${h.dir}${h.role ? ` ${h.role}` : ''}: ${h.reason}${h.ids ? ` [${h.ids.join(' ')}]` : ''}`));
  if (r.types) out.push('scorers:', ...r.types.map((t) => `${t.type}: ${t.hits.length} of ${t.judged} failed, pass rate ${pct(t.rate)}${t.unclear ? `, ${t.unclear} insufficient` : ''}`));
  if (r.lastFix) out.push(`last fix ${r.lastFix}`);
  if (r.fixing !== undefined) out.push(`fixes took ${pct(r.fixing)} of the tokens, judging ${pct(r.judging)}`);
  return out.join('\n');
}

const next = (home) => path.join(home, '.git', 'next-fix.json');

function run(argv, io = {}) {
  io = { gh: store.gh, ...io };
  const [cmd, dir, ...a] = argv;
  if (cmd === 'save' && /^\d+$/.test(a[0] || '')) return save(dir, a[0], io);
  if (cmd === 'todo') {
    const home = store.open(io);
    const todo = store.items(home).filter((i) => !i.judged);
    const now = todo.slice(0, JUDGE_MAX);
    return [todo.length ? `JUDGE ${now.length} of ${todo.length}` : 'NOTHING TO JUDGE', `HOME ${home}`, ...now.map((i) => `ITEM ${i.dir}`)].join('\n');
  }
  if (cmd === 'judged' && /^\d+(\.\d+)?$/.test(a[0] || '')) {
    const home = path.resolve(dir, '../../..');
    const scores = check(parseTaste(read(path.join(dir, 'taste.md'))), read(path.join(dir, 'trace.md')));
    fs.rmSync(path.join(dir, 'taste.md'), { force: true });
    const [repo, n] = path.resolve(dir).split(path.sep).slice(-2);
    store.put(path.join(dir, 'verdicts.json'), { date: new Date().toISOString(), tokens: kilo(a[0]), scores }); // also without a usable verdict: an item is judged once
    store.push(home, `tasting: verdicts ${repo} ${n}`, `tasting/${repo}/${n}/verdicts.json`);
    const of = (v) => Object.keys(scores).filter((s) => scores[s].verdict === v);
    return [`${repo} ${n}: ${of('pass').length} pass, ${of('fail').length} fail, ${of('insufficient').length} insufficient, ${kilo(a[0])}K`,
      ...of('fail').map((s) => `- ${s} ${scores[s].role}: ${scores[s].reason} [${scores[s].ids.join(' ')}]`)].join('\n');
  }
  if (cmd === 'rank' && dir) {
    const fixes = store.fixes(dir).map((f) => { const pr = io.gh(`repos/${f.repo}/pulls/${f.pr}`); return { ...f, open: pr.state === 'open', mergedAt: pr.merged_at, sha: pr.merge_commit_sha }; });
    const r = rank(store.items(dir), fixes);
    fs.rmSync(next(dir), { force: true });
    if (r.next) store.put(next(dir), r.next);
    return format(r);
  }
  if (cmd === 'close' && /[\\/]tasting-\w+[\\/]home$/.test(dir || '')) { store.close(dir); return 'closed'; }
  const due = dir && store.json(next(dir));
  if (['clone', 'deliver', 'undo'].includes(cmd) && !due) throw new Error('run rank first: it decides whether a fix is due');
  if (cmd === 'clone' && /^[^/\s]+\/[^/\s]+$/.test(a[0] || '')) return deliver.clone(dir, a[0], due.type);
  if (cmd === 'deliver' && a.length === 4 && due.type !== 'undo') return deliver.deliver(dir, a[0], { ...due, tokens: kilo(a[1]), title: a[2], body: read(a[3]) }, io);
  if (cmd === 'undo' && due.type === 'undo') return deliver.undo(dir, due, io);
  throw new Error('usage: tasting.js save|todo|judged|rank|clone|deliver|undo ... (see the top of the file)');
}

module.exports = { JUDGED, SYMPTOMS, NOTED, kilo, parseTaste, check, itemLog, writeLog, sweep, save, rank, format, run };

if (require.main === module) {
  try { console.log(run(process.argv.slice(2))); } catch (e) { console.error(e.stderr ? store.why(e) : e.message); process.exit(1); }
}
