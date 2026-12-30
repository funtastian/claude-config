#!/usr/bin/env node
// The mechanical half of the SM. State lives in work/<n>/status.md; the first word of the output says what to do:
//   NEXT <agent> + prompt | ASK <why> | SLICE <n> | FINISH | PARKED <reason> | MERGED | HOLD | PENDING | STOP <why>
// Usage: node conductor.js start <repo dir> <owner/repo> <issue> <XS|S|M|L> [--discovery] [--unattended]
//        node conductor.js after <worktree> <role> <status> <tokens in K> [conflict...]
//        node conductor.js answer|object|park <worktree> <words...>
//        node conductor.js finish <worktree>          words: text, or @<file>
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const gate = require('./merge-gate.js');
const triage = require('./pr-triage.js');
const TASTING = path.join(__dirname, '../../../../tasting');
const tasting = require('../../../../tasting/skills/tasting/scripts/tasting.js');
const trace = require('../../../../tasting/skills/tasting/scripts/trace.js');

const MARK = '<!-- roles -->';
const FILE = { ba: 'plan', explorer: 'explore', architect: 'design', dev: 'implement', tester: 'test', reviewer: 'review', taster: 'taste' };
const STATUS = { ba: ['done', 'discovery'], explorer: ['done'], architect: ['done', 'handback'], dev: ['done', 'blocked', 'handback'], tester: ['pass', 'fail'], reviewer: ['approve', 'changes-requested'], taster: ['done'] };
const FIRST = { S: 'dev', M: 'ba', L: 'ba' };
const MAX_FIXES = 1;
const TRUSTED = ['OWNER', 'MEMBER', 'COLLABORATOR'];

const sh = (cmd, args) => execFileSync(cmd, args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] });
const section = (text, name) => (text.match(new RegExp(`^## ${name}[^\\n]*\\n([\\s\\S]*?)(?=^## |(?![\\s\\S]))`, 'm')) || ['', ''])[1].trim();
const slug = (title) => title.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean).slice(0, 5).join('-').slice(0, 40).replace(/-$/, '') || 'item';

class Item {
  constructor(wt, io) {
    this.wt = wt;
    this.io = io;
    const n = path.basename(wt).match(/^(\d+)-/);
    if (!n) throw new Error(`not an item worktree: ${wt}`);
    this.n = n[1];
    this.dir = path.join(wt, 'work', this.n);
  }
  read(f) { const p = path.join(this.dir, f); return fs.existsSync(p) ? fs.readFileSync(p, 'utf8').replace(/\r\n/g, '\n') : ''; }
  write(f, text) { fs.mkdirSync(this.dir, { recursive: true }); fs.writeFileSync(path.join(this.dir, f), text); }
  head(key) { return (this.read('status.md').match(new RegExp(`\\b${key}: *(\\S+)`)) || [])[1]; }
  log(line) { fs.appendFileSync(path.join(this.dir, 'status.md'), `- ${this.io.now().toISOString().slice(0, 10)} ${line}\n`); }
  lines(re) { return this.read('status.md').split('\n').filter((l) => re.test(l)); }
  git(...a) { return this.io.sh('git', ['-C', this.wt, ...a]); }
  get repo() { return this.head('repo'); }
  get lane() { return this.head('lane'); }
  commit(msg, ...paths) {
    paths = paths.filter((p) => fs.existsSync(path.join(this.wt, p)) || this.git('ls-files', '--', p).trim());
    if (paths.length) this.git('add', '-A', '--', ...paths);
    if (this.git('diff', '--cached', '--name-only').trim()) this.git('commit', '-q', '-m', msg);
  }
  label(add, remove) {
    const have = JSON.parse(this.io.gh(['api', `repos/${this.repo}/issues/${this.n}`])).labels.map((l) => l.name);
    for (const l of remove.filter((x) => have.includes(x))) this.io.gh(['api', '-X', 'DELETE', `repos/${this.repo}/issues/${this.n}/labels/${l}`]);
    for (const l of add.filter((x) => !have.includes(x))) this.io.gh(['api', `repos/${this.repo}/issues/${this.n}/labels`, '-f', `labels[]=${l}`]);
  }
  comment(text, on = this.n) { this.io.gh(['api', `repos/${this.repo}/issues/${on}/comments`, '-f', `body=${text}\n\n${MARK}`]); }
  runFile(line) {
    if (this.head('mode') !== 'unattended') return;
    fs.appendFileSync(path.join(path.resolve(this.wt, this.git('rev-parse', '--git-common-dir').trim()), 'unattended-run.md'), `#${this.n} ${line}\n`);
  }
}

const round = (it, role) => Math.max(0, ...it.lines(new RegExp(`^- \\S+ ${role} round \\d+`)).map((l) => Number(l.match(/round (\d+)/)[1])));
// Fix rounds count from the last change of plan.
const fixes = (it) => it.read('status.md').split(/^- \S+ (?:user objected|conflict): /m).pop().split('\n').filter((l) => /^- \S+ fix after /.test(l)).length;

function dispatch(it, role, { k = Math.max(1, round(it, role)), mode, review, answers, conflict, problem } = {}) {
  it.commit(`status: #${it.n}`, `work/${it.n}`);
  const sha = it.git('rev-parse', 'HEAD').trim();
  it.log(`${role} round ${k} dispatched at ${sha}`);
  const bug = /^labels: .*\bbug\b/m.test(it.read('status.md'));
  const p = [`NEXT roles:${role}`, `ISSUE: #${it.n} (spec: ${it.wt}/work/${it.n}/issue.md)`, `WORKTREE: ${it.wt}`];
  if (role === 'ba') p.push(`MODE: ${mode || (bug ? 'bug' : 'story')}`, `ANSWERS: ${answers || 'none'}`, ...(mode === 'revise' ? [`CONFLICT: ${conflict || 'none'}`] : []));
  if (role === 'architect') p.push(`MODE: ${bug ? 'tasks' : 'full'}`);
  if (['dev', 'tester', 'reviewer'].includes(role)) p.push(`BASE: ${it.head('base')}`);
  if (role === 'dev') p.push(`ROUND: ${k}   REVIEW: ${review || 'none'}`, `ANSWERS: ${answers || 'none'}`);
  if (role === 'taster') p.push(`SCORERS: ${TASTING}/scorers.md`.replace(/\\/g, '/'), `TRACE: ${answers[0]}`, `DIFF: ${answers[1]}`);
  if (problem) p.push(`PROBLEM with your last run, fix it first: ${problem}`);
  return p.join('\n');
}

function park(it, reason, details = '') {
  it.log(`parked: ${reason.replace(/\s+/g, ' ').slice(0, 200)}`);
  it.commit(`status: #${it.n} parked`, `work/${it.n}`);
  it.git('push', '-q', '-u', 'origin', it.head('branch'));
  it.label(['needs-you'], ['in-progress', 'ready']);
  it.comment(`Parked: ${reason}${details ? `\n\n${details}` : ''}\n\nTo accept every recommendation, add the label \`approved\`. To change something, comment first, then add the label.`);
  it.runFile(reason.split('\n')[0].slice(0, 200));
  return `PARKED ${reason}`;
}

function changed(it, since) {
  const work = it.git('status', '--porcelain', '-uall', '-z').split('\0').filter((l) => /^.. /.test(l)).map((l) => ({ file: l.slice(3), untracked: l.startsWith('??') }));
  const commits = it.git('diff', '--name-only', '-z', since, 'HEAD').split('\0').filter(Boolean);
  return { work: work.filter((c) => c.file !== `work/${it.n}/status.md`), commits };
}

// Undoes what a role was not allowed to touch; returns a problem it cannot fix, or null.
function verify(it, role, since) {
  const own = `work/${it.n}/${FILE[role]}.md`;
  const { work, commits } = changed(it, since);
  if (!it.read(`${FILE[role]}.md`)) return `${own} is missing`;
  if (role === 'dev') {
    const left = work.filter((c) => !gate.isRecord(c.file));
    if (left.length) return `uncommitted files: ${left.map((c) => c.file).join(', ')}`;
    return commits.some((f) => !gate.isRecord(f)) || /^## Review round/m.test(it.read('implement.md')) ? null : 'no commits';
  }
  const allowed = (f) => f === own || (role === 'tester' && (gate.isTest(f) || f.startsWith(`work/${it.n}/evidence/`)));
  const strays = work.filter((c) => !allowed(c.file));
  for (const c of strays) c.untracked ? it.git('clean', '-fq', '--', c.file) : it.git('checkout', '-q', 'HEAD', '--', c.file);
  const bad = commits.filter((f) => !allowed(f) && f !== `work/${it.n}/status.md`);
  for (const f of bad) it.git('ls-tree', '--name-only', since, '--', f).trim() ? it.git('checkout', '-q', since, '--', f) : it.git('rm', '-q', '--', f);
  if (bad.length) it.git('commit', '-q', '-m', `revert: changes the ${role} may not make (#${it.n})`);
  const undone = [...strays.map((c) => c.file), ...bad];
  if (undone.length) it.log(`reverted ${role} changes: ${undone.join(', ')}`);
  return null;
}

function budget(it, role) {
  const readme = fs.readFileSync(path.join(__dirname, '../../../../README.md'), 'utf8').replace(/\r\n/g, '\n');
  const lane = (readme.match(new RegExp(`^### Lane ${it.lane}\\n([\\s\\S]*?)(?=^#|(?![\\s\\S]))`, 'm')) || [])[1] || '';
  return Number((lane.match(new RegExp(`^\\| ${role === 'ba' ? 'BA' : role} \\| (\\d+)K`, 'im')) || [])[1]) || Infinity;
}

function after(it, role, status, tokens, detail) {
  if (!(STATUS[role] || []).includes(status) || !/^\d+(\.\d+)?$/.test(tokens || '')) throw new Error(`usage: after <worktree> <role> <status> <tokens in K>; ${role}: ${(STATUS[role] || ['unknown role']).join(', ')}`);
  const sent = it.lines(new RegExp(`^- \\S+ ${role} round \\d+ dispatched at`)).pop();
  if (!sent) throw new Error(`${role} was not dispatched`);
  const k = round(it, role);
  it.log(`${role} round ${k} ${tokens}K ${status}${Number(tokens) > budget(it, role) ? ' OVER BUDGET' : ''}`);

  let problem = null;
  if (!['blocked', 'handback'].includes(status)) {
    problem = verify(it, role, sent.split(' at ')[1].trim());
    const claim = role === 'tester' ? it.read('test.md').match(/^STATUS:\s*(\S+)\s*$/m) : role === 'reviewer' ? it.read('review.md').match(/^VERDICT:\s*(\S+)\s*$/m) : null;
    if (!problem && role === 'taster' && !tasting.parseTaste(it.read('taste.md')).length) problem = 'taste.md has no verdict in the asked format';
    if (!problem && claim && claim[1] !== status) problem = `you returned ${status}, but your file says ${claim[1]}`;
    if (!problem && role === 'architect') {
      const c = it.read('design.md').match(/^Coverage: *(\d+)\/(\d+)/m);
      if (!c || c[1] !== c[2]) problem = `coverage is ${c ? `${c[1]}/${c[2]}` : 'missing'}; every criterion needs a task`;
    }
  }
  if (problem) {
    const before = it.lines(new RegExp(`^- \\S+ problem ${role} round ${k}:`)).length;
    it.log(`problem ${role} round ${k}: ${problem}`);
    if (role === 'taster') return `FINISH ${it.wt}`; // an item never waits for its judge
    return before ? park(it, `${role}: ${problem}`) : dispatch(it, role, { k, problem, review: role === 'dev' && k > 1 ? lastReview(it) : null });
  }
  if (role !== 'dev') it.commit(`${FILE[role]}: #${it.n}${k > 1 ? ` round ${k}` : ''}`, `work/${it.n}`, ...(role === 'tester' ? changed(it, 'HEAD').work.map((c) => c.file) : []));

  const fix = (file, details) => {
    if (fixes(it) >= MAX_FIXES) return park(it, `${role}: ${status} after round ${k}`, details);
    it.log(`fix after ${file}`);
    return dispatch(it, 'dev', { k: round(it, 'dev') + 1, review: `work/${it.n}/${file}` });
  };
  switch (`${role} ${status}`) {
    case 'ba done': return dispatch(it, it.lane !== 'L' ? 'dev' : round(it, 'explorer') ? 'architect' : 'explorer', { k: it.lane !== 'L' ? round(it, 'dev') + 1 : undefined });
    case 'ba discovery': return `ASK the options and the recommendation in ${it.wt}/work/${it.n}/plan.md`;
    case 'explorer done': return dispatch(it, 'architect');
    case 'architect done': return dispatch(it, 'dev', { k: round(it, 'dev') + 1 });
    case 'architect handback':
      if (/slice it\W*$/i.test(detail)) return `SLICE ${it.n}`;
      if (!detail) throw new Error('add the CONFLICT line');
      if (it.lines(/^- \S+ conflict: /).length) return park(it, `second conflict: ${detail}`);
      it.log(`conflict: ${detail}`);
      return dispatch(it, 'ba', { k: round(it, 'ba') + 1, mode: 'revise', conflict: detail });
    case 'dev done': return dispatch(it, it.lane === 'S' ? 'reviewer' : 'tester', { k });
    case 'dev blocked': return 'ASK the questions the Dev returned, each with its recommendation';
    case 'dev handback': return park(it, 'the Dev handed back after failed attempts', section(it.read('implement.md'), 'Deviations'));
    case 'tester pass': return dispatch(it, 'reviewer', { k });
    case 'tester fail': return fix('test.md', section(it.read('test.md'), 'Failing tests'));
    case 'reviewer changes-requested': return fix('review.md', section(it.read('review.md'), 'Findings'));
    case 'reviewer approve': {
      const files = it.read('taste.md') ? null : judgeFiles(it);
      return files ? dispatch(it, 'taster', { answers: files }) : `FINISH ${it.wt}`;
    }
    default: return `FINISH ${it.wt}`;
  }
}

const judgeFiles = (it) => { const f = trace.digest(it.wt, it.n, it.head('base')); return f && f.map((x) => x.replace(/\\/g, '/')); };
const lastReview = (it) => { const l = it.lines(/^- \S+ fix after /).pop(); return l ? `work/${it.n}/${l.split('after ')[1]}` : null; };

// The user's words since the last park comment; the kitchen posts under the user's account, so its own comments carry MARK.
function userAnswer(it, labels) {
  const all = JSON.parse(it.io.gh(['api', '--paginate', '--slurp', `repos/${it.repo}/issues/${it.n}/comments?per_page=100`])).flat();
  const last = all.map((c) => c.body.includes(MARK)).lastIndexOf(true);
  const words = all.slice(last + 1).filter((c) => TRUSTED.includes(c.author_association)).map((c) => c.body.trim());
  if (labels.includes('approved')) words.push(words.length ? 'Otherwise follow the recommendations.' : 'Follow every recommendation.');
  return last >= 0 && words.length ? words.join(' / ').replace(/\s+/g, ' ') : null;
}

function start(root, repo, n, lane, flags, io) {
  if (!/^[^/\s]+\/[^/\s]+$/.test(repo || '') || !/^\d+$/.test(n || '') || !/^(XS|S|M|L)$/.test(lane || '')) throw new Error('usage: start <repo dir> <owner/repo> <issue> <XS|S|M|L> [--discovery] [--unattended]');
  const git = (...a) => io.sh('git', ['-C', root, ...a]);
  const api = (p) => JSON.parse(io.gh(['api', p]));
  const issue = api(`repos/${repo}/issues/${n}`);
  const labels = issue.labels.map((l) => l.name);
  if (issue.state !== 'open') return `STOP #${n} is closed`;
  if (labels.includes('epic')) return `SLICE ${n}`;
  const base = api(`repos/${repo}`).default_branch;
  git('fetch', '-q', 'origin');
  const known = git('for-each-ref', '--format=%(refname:short)', `refs/heads/${n}-*`, `refs/remotes/origin/${n}-*`).split('\n').filter(Boolean).map((b) => b.replace(/^origin\//, ''));
  const branch = known[0] || `${n}-${slug(issue.title)}`;
  const open = api(`repos/${repo}/pulls?head=${repo.split('/')[0]}:${branch}&state=open`)[0];
  if (open) {
    if (labels.includes('approved')) io.gh(['api', '-X', 'DELETE', `repos/${repo}/issues/${n}/labels/approved`]);
    return `STOP #${n} already has an open PR: ${open.html_url}`;
  }
  const wt = path.join(path.resolve(root), '.claude', 'worktrees', branch).replace(/\\/g, '/');
  if (!fs.existsSync(wt)) {
    if (!known.length) git('worktree', 'add', '-q', '--no-track', '-b', branch, wt, `origin/${base}`);
    else git('worktree', 'add', '-q', wt, branch); // a branch only on origin is tracked automatically
  }
  const it = new Item(wt, io);
  const old = it.read('status.md');
  const resumed = /\brepo: /.test(old);
  if (!resumed) {
    const sha = git('merge-base', `origin/${base}`, branch).trim();
    if (!old) tasting.sweep(wt, n);
    it.commit('sweep: work records of finished items', 'work', '.kitchen'); // .kitchen may not exist yet
    it.write('issue.md', `# ${issue.title}\n\n${(issue.body || '').replace(/\r\n/g, '\n')}\n`);
    it.write('status.md', `issue: #${n}   lane: ${lane}   branch: ${branch}   base: ${sha}\nrepo: ${repo}   mode: ${flags.unattended ? 'unattended' : 'attended'}\nlabels: ${labels.join(', ')}\nlog:\n${old.split(/^log:\n/m)[1] || ''}`);
  } else it.write('status.md', old.replace(/mode: \S+/, `mode: ${flags.unattended ? 'unattended' : 'attended'}`));
  const answers = userAnswer(it, labels);
  it.label(['in-progress'], ['ready', 'blocked', 'needs-you', 'approved']);
  if (!resumed) it.comment(`Started (lane ${it.lane}).`);
  if (it.lane === 'XS') { it.commit(`status: #${n}`, `work/${n}`); return `NEXT you: make the edit in ${wt}, run its check, commit, then finish\n${issue.title}`; }

  const last = it.lines(/^- \S+ \w+ round \d+ dispatched at/).pop();
  if (!resumed || !last) {
    const role = it.read('plan.md') ? (it.lane === 'L' ? 'explorer' : 'dev') : FIRST[it.lane];
    return dispatch(it, role, { answers, mode: role === 'ba' && flags.discovery ? 'discovery' : undefined });
  }
  const [, role, k] = last.match(/^- \S+ (\w+) round (\d+)/);
  const done = it.lines(new RegExp(`^- \\S+ ${role} round ${k} [\\d.]+K`)).pop();
  if (done && !it.lines(/^- \S+ parked: /).length && /approve/.test(done)) return `FINISH ${wt}`;
  if (role === 'taster') return `FINISH ${wt}`;
  return dispatch(it, role, { k: Number(k), answers, review: role === 'dev' ? lastReview(it) : null });
}

function prBody(it, sha) {
  const link = (f) => `[${f}](https://github.com/${it.repo}/blob/${sha}/work/${it.n}/${f})`;
  const verdict = (it.read('review.md').match(/^VERDICT:.*$/m) || ['Lane XS, no review'])[0];
  const decided = section(it.read('plan.md'), 'Decided for you');
  const files = ['design.md', 'implement.md', 'test.md', 'review.md'].filter((f) => it.read(f)).map(link);
  return [section(it.read('implement.md'), 'Summary').split('\n').filter(Boolean).slice(0, 3).join('\n'), verdict,
    decided && `## Decided for you\n${decided}`, files.join(' · '), `Closes #${it.n}`].filter(Boolean).join('\n\n');
}

function bumpPlugin(it) {
  const f = path.join(it.wt, 'roles/.claude-plugin/plugin.json');
  if (!fs.existsSync(f) || !it.git('diff', '--name-only', it.head('base'), 'HEAD', '--', 'roles').trim()) return;
  const text = fs.readFileSync(f, 'utf8');
  const v = (t) => JSON.parse(t).version;
  if (v(text) !== v(it.git('show', `${it.head('base')}:roles/.claude-plugin/plugin.json`))) return;
  const next = v(text).replace(/\d+$/, (x) => Number(x) + 1);
  fs.writeFileSync(f, text.replace(`"${v(text)}"`, `"${next}"`));
  it.commit(`roles ${next}`, 'roles/.claude-plugin/plugin.json');
}

function finish(it, run) {
  bumpPlugin(it);
  tasting.run(['log', it.wt, it.n]);
  it.commit(`status: #${it.n}`, `work/${it.n}`, '.kitchen/log');
  const branch = it.head('branch');
  it.git('push', '-q', '-u', 'origin', branch);
  const api = (p) => JSON.parse(it.io.gh(['api', p]));
  let pr = api(`repos/${it.repo}/pulls?head=${it.repo.split('/')[0]}:${branch}&state=open`)[0];
  if (!pr) {
    const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'pr-')), 'body.md');
    fs.writeFileSync(file, prBody(it, it.git('rev-parse', 'HEAD').trim()));
    pr = JSON.parse(it.io.gh(['api', `repos/${it.repo}/pulls`, '-f', `title=${it.read('issue.md').split('\n')[0].replace(/^# /, '')}`, '-f', `head=${branch}`,
      '-f', `base=${api(`repos/${it.repo}`).default_branch}`, '-F', `body=@${file}`]));
    it.comment(`PR: ${pr.html_url}`);
  }
  run.triage([it.repo, String(pr.number)]);
  let line;
  try { line = run.gate([it.repo, String(pr.number), it.n, it.lane]); } catch (e) { line = `HOLD the gate failed: ${e.message.split('\n')[0]}`; }

  if (/^HOLD .*\bCI failed/.test(line) && it.lane !== 'XS' && fixes(it) < MAX_FIXES) {
    it.git('pull', '-q', '--ff-only');
    it.write('ci.md', `# CI failed\n${ciLog(it, api)}\n`);
    it.log('fix after ci.md');
    return `${line}\n${dispatch(it, 'dev', { k: round(it, 'dev') + 1, review: `work/${it.n}/ci.md` })}`;
  }
  if (line.startsWith('MERGED')) {
    it.label([], ['in-progress']);
    it.comment(`Merged by the kitchen (${line.split(' ')[1]}).`);
    it.runFile(`${pr.html_url} merged`);
  } else if (line.startsWith('HOLD')) {
    it.label(['needs-you'], ['in-progress']);
    run.triage([it.repo, String(pr.number)]);
    it.comment(line, pr.number);
    it.runFile(`${pr.html_url} ${line.slice(5)}`);
  }
  const found = [['plan.md', 'Findings'], ...['explore.md', 'design.md', 'implement.md', 'test.md', 'review.md'].map((f) => [f, 'Out of scope'])]
    .map(([f, s]) => section(it.read(f), s).split('\n').filter((l) => /^- (?!none\b)/i.test(l)).join('\n')).filter(Boolean).join('\n');
  const over = it.lines(/OVER BUDGET$/).map((l) => l.replace(/^- \S+ /, ''));
  return [line, `PR ${pr.html_url}`, ...over, ...(found && !line.startsWith('PENDING') ? ['findings to file:', found] : [])].join('\n');
}

function ciLog(it, api) {
  const failed = api(`repos/${it.repo}/commits/${it.git('rev-parse', 'HEAD').trim()}/check-runs?per_page=100`).check_runs.filter((r) => r.conclusion === 'failure');
  return failed.map((r) => {
    let text = '';
    try { text = it.io.gh(['api', `repos/${it.repo}/actions/jobs/${r.id}/logs`]).split('\n').map((l) => l.replace(/^\S+Z /, '')).slice(-120).join('\n'); } catch { text = r.html_url; }
    return `## ${r.name}\n${text}`;
  }).join('\n');
}

function run(argv, io = {}) {
  io = { sh, gh: (a) => sh('gh', a), now: () => new Date(), triage: triage.run, gate: gate.run, ...io };
  const flags = { unattended: argv.includes('--unattended'), discovery: argv.includes('--discovery') };
  const [cmd, dir, ...a] = argv.filter((x) => x !== '--unattended' && x !== '--discovery');
  if (cmd === 'start') return start(dir, a[0], a[1], a[2], flags, io);
  if (!dir || !['after', 'answer', 'object', 'park', 'finish'].includes(cmd)) throw new Error('usage: conductor.js start|after|answer|object|park|finish ...');
  const it = new Item(path.resolve(dir).replace(/\\/g, '/'), io);
  const text = (list) => (/^@./.test(list[0] || '') ? fs.readFileSync(list[0].slice(1), 'utf8') : list.join(' ')).trim();
  const words = text(a);
  if (cmd === 'after') return after(it, a[0], a[1], a[2], text(a.slice(3)));
  if (cmd === 'finish') return finish(it, io);
  if (!words) throw new Error(`usage: ${cmd} <worktree> <words...>`);
  if (cmd === 'park') return park(it, words);
  if (cmd === 'object') {
    if (!it.read('plan.md')) throw new Error('no plan to change');
    it.log(`user objected: ${words.replace(/\s+/g, ' ')}`);
    return dispatch(it, 'ba', { k: round(it, 'ba') + 1, mode: 'revise', answers: words });
  }
  const role = it.lines(/ round \d+ dispatched at/).pop().match(/^- \S+ (\w+)/)[1];
  return dispatch(it, role, { answers: words, review: role === 'dev' ? lastReview(it) : null });
}

module.exports = { run, slug };

if (require.main === module) {
  try {
    console.log(run(process.argv.slice(2)));
  } catch (e) {
    console.error(`${e.message}${e.stderr ? `\n${e.stderr}` : ''}`);
    process.exit(1);
  }
}
