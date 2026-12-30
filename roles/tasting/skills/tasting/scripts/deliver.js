// Turns a prepared fix into one PR in the repo that causes the mistake. Never an issue, never a merge.
const fs = require('node:fs');
const path = require('node:path');
const store = require('./store.js');
const trace = require('./trace.js');
const bump = require('../../../../sm/skills/sm/scripts/bump.js');

const PROMPT = /(^|\/)(agent|SKILL|CLAUDE|AGENTS|scorers)\.md$|(^|\/)ref\/[^/]+\.md$/;
const lower = (t) => t.toLowerCase();

function clone(home, repo, type) {
  const dir = path.join(path.dirname(home), 'fix', repo.split('/')[1]).replace(/\\/g, '/');
  fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
  store.sh('git', ['clone', '-q', '--filter=blob:none', store.url(repo), dir]);
  const git = (...a) => store.sh('git', ['-C', dir, ...a]).trim();
  store.put(path.join(dir, '.git', 'tasting.json'), { repo, base: git('rev-parse', 'HEAD'), into: git('rev-parse', '--abbrev-ref', 'HEAD') });
  git('checkout', '-q', '-b', `tasting/${type}-${new Date().toISOString().slice(0, 10)}`);
  return dir;
}

// What a text for a public repo gives away about the saved items: repo names, paths, identifiers, trace ids, or six words in a row.
// Whatever the public repo already says itself is no leak.
const SIGNED = /^.*(Co-Authored-By:|Claude-Session:|Generated with \[Claude Code\]|https:\/\/claude\.ai\/code\/).*$/gm; // in every commit, so also in every trace
function leaks(text, home, repo, known) {
  text = text.replace(SIGNED, '');
  const saved = store.items(home).filter((i) => i.repo !== repo);
  const has = (list, t) => list.has(lower(t));
  const words = (t) => lower(t).split(/[^\p{L}\p{N}_]+/u).filter(Boolean);
  const grams = (t) => { const w = words(t); return w.slice(5).map((_, i) => w.slice(i, i + 6).join(' ')); };
  const names = (t) => t.match(/[\w.-]+(?:\/[\w.-]+)+|\b[a-z]\w*_\w+\b|\b[a-z]+[A-Z]\w+\b|\b(?:[A-Z][a-z0-9]+){2,}\b/g) || [];
  const secret = new Set(), said = new Set();
  for (const i of saved) {
    const files = ['trace.md', 'diff.patch'].map((f) => path.join(i.dir, f)).filter((f) => fs.existsSync(f)).map((f) => fs.readFileSync(f, 'utf8'));
    for (const t of [...files, ...Object.values(i.scores).map((s) => s.reason || '')]) {
      for (const x of names(t)) if (x.length >= 8) secret.add(lower(x.replace(/^(\.|a|b)\//, '')));
      for (const g of grams(t)) said.add(g);
    }
  }
  const publicNames = new Set(names(known).map(lower)), publicGrams = new Set(grams(known)), publicText = lower(known);
  const found = [
    ...saved.flatMap((i) => [i.repo.split('/')[1]]).filter((r, k, l) => l.indexOf(r) === k && new RegExp(`(^|[^\\w-])${r.replace(/\W/g, '\\$&')}($|[^\\w-])`, 'i').test(text)),
    ...(text.match(/\bint-[0-9a-f]{8,}/g) || []).filter((x) => !publicText.includes(x)),
    ...names(text).filter((x) => has(secret, x) && !has(publicNames, x) && !publicText.includes(lower(x))),
    ...grams(text).filter((g) => said.has(g) && !publicGrams.has(g)),
  ];
  return [...new Set(found)];
}

function deliver(home, dir, fix, io) {
  const { repo, base, into } = store.json(path.join(dir, '.git', 'tasting.json'));
  const git = (...a) => store.sh('git', ['-C', dir, ...a]);
  const branch = git('rev-parse', '--abbrev-ref', 'HEAD').trim();
  if (!branch.startsWith('tasting/')) throw new Error(`the clone is on ${branch}, not on its own branch`);
  if (git('status', '--porcelain').trim()) throw new Error('uncommitted changes in the clone');
  const files = git('diff', '--name-only', base, 'HEAD').split('\n').filter(Boolean);
  if (!files.length) throw new Error('no change in the clone');
  if (fix.type !== 'undo' && files.some((f) => PROMPT.test(f)) && !/^## Prompt test/m.test(fix.body)) throw new Error('the fix changes a prompt: test it with /roles:eval-prompt and report under "## Prompt test"');

  const added = git('diff', base, 'HEAD').split('\n').filter((l) => /^\+/.test(l)).map((l) => l.slice(1)).join('\n');
  const text = [fix.title, fix.body, branch, git('log', '--format=%B', `${base}..HEAD`), files.join('\n'), added].join('\n');
  if (trace.hasSecret(text)) throw new Error('the fix or its text holds what looks like a secret');
  if (io.gh(`repos/${repo}`).private !== true) {
    // -I: text files only. The empty pattern prints every line.
    const found = leaks(text, home, repo, git('grep', '-hI', '', base) + git('ls-tree', '-r', '--name-only', base));
    if (found.length) throw new Error(`${repo} is public; take these out, they come from a private repo:\n${found.slice(0, 20).map((x) => `- ${x}`).join('\n')}`);
  }
  bump(dir, base);
  git('push', '-q', '-u', 'origin', branch);
  const body = path.join(dir, '.git', 'pr-body.md');
  fs.writeFileSync(body, fix.body);
  const pr = io.gh(`repos/${repo}/pulls`, '-f', `title=${fix.title}`, '-f', `head=${branch}`, '-f', `base=${into}`, '-F', `body=@${body}`);
  store.addFix(home, { type: fix.type, repo, pr: pr.number, items: fix.items, tokens: fix.tokens, date: new Date().toISOString(), ...(fix.undoes && { undoes: fix.undoes }) });
  return `PR ${pr.html_url}${fix.room !== undefined && fix.tokens > fix.room ? `\nOVER BUDGET ${fix.tokens}K of ${fix.room}K` : ''}`;
}

function undo(home, due, io) {
  const dir = clone(home, due.repo, `undo-${due.undoes}`);
  const git = (...a) => store.sh('git', ['-C', dir, ...a]);
  const version = 'roles/.claude-plugin/plugin.json'; // every later change bumped it: keep the current one, deliver bumps it again
  try { git('revert', '-n', due.sha); } catch { /* judged by what is left */ }
  if (fs.existsSync(path.join(dir, version))) git('checkout', 'HEAD', '--', version);
  const left = git('diff', '--name-only', '--diff-filter=U').trim();
  if (left) throw new Error(`the revert conflicts in ${left.replace(/\n/g, ', ')}; propose the undo by hand`);
  git('commit', '-q', '-m', `Revert #${due.undoes}: it did not help`);
  return deliver(home, dir, { ...due, tokens: 0, title: `Revert #${due.undoes}: it did not help`, body: `The fix in #${due.undoes} did not lower the failures it was made for.\n\n${due.text.replace(/^\S+ /, '')}\n\nMerge to undo it, close to keep it.\n` }, io);
}

module.exports = { clone, leaks, deliver, undo };
