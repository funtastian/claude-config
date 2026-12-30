#!/usr/bin/env node
// Traces of role runs, in the entry format of Beads' interactions.jsonl: append-only, one event per line, ratings are `label` entries
// that point at a parent. Kept in <git common dir>/kitchen-traces/<issue>.jsonl: traces hold prompts and output, so they are never pushed.
// Usage: node trace.js hook                      (SubagentStop hook, JSON on stdin; never fails the session)
//        node trace.js digest <worktree> <issue> writes the short version and the diff for the judge, prints their paths
const { execFileSync } = require('node:child_process');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const DIGEST_MAX = 40000;
const DIFF_MAX = 30000;
const KEEP_DAYS = 90;

const SECRETS = [
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(-----END [A-Z ]*PRIVATE KEY-----|$)/g, '[secret]'],
  [/\b(gh[pousr]_\w{20,}|github_pat_\w{20,}|sk-[\w-]{16,}|AKIA[0-9A-Z]{16}|xox[abprs]-[\w-]{10,}|eyJ[\w-]{10,}\.[\w-]{10,}\.[\w-]+)/g, '[secret]'],
  [/\b(bearer|basic)\s+[\w.~+/=-]{12,}/gi, '$1 [secret]'],
  [/(\/\/[^/\s:@]+:)[^/\s@]+@/g, '$1[secret]@'],
  [/((?:password|passwd|secret|token|api[_-]?key|private[_-]?key|credential)s?["']?\s*[=:]\s*["']?)[^\s"',;]{6,}/gi, '$1[secret]'],
];
const mask = (t) => SECRETS.reduce((s, [re, to]) => s.replace(re, to), t);
const cut = (t, n) => (t.length > n ? `${t.slice(0, Math.ceil(n / 2))} […] ${t.slice(-Math.floor(n / 2))}` : t);
const clean = (t, n) => cut(mask(String(t || '')).trim(), n);
const git = (wt, ...a) => execFileSync('git', ['-C', wt, ...a], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'] });

const dir = (wt) => path.join(path.resolve(wt, git(wt, 'rev-parse', '--git-common-dir').trim()), 'kitchen-traces');
const file = (wt, n) => path.join(dir(wt), `${n}.jsonl`);
const load = (wt, n) => (fs.existsSync(file(wt, n)) ? fs.readFileSync(file(wt, n), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []);
function append(wt, n, entries) {
  if (!entries.length) return;
  fs.mkdirSync(dir(wt), { recursive: true, mode: 0o700 });
  fs.appendFileSync(file(wt, n), entries.map((e) => `${JSON.stringify(e)}\n`).join(''), { mode: 0o600 });
}
// Beads ids are int-<32 hex>. Hashed instead of random, so a run that stops twice is not recorded twice.
const id = (...parts) => `int-${crypto.createHash('sha256').update(parts.join('\0')).digest('hex').slice(0, 32)}`;

const blocks = (e) => { const c = e.message && e.message.content; return typeof c === 'string' ? [{ type: 'text', text: c }] : Array.isArray(c) ? c : []; };
const plain = (c) => (typeof c === 'string' ? c : Array.isArray(c) ? c.map((b) => b.text || '').join('\n') : '');

function entries(transcript, base) {
  const lines = transcript.split('\n').flatMap((l) => { try { return [JSON.parse(l)]; } catch { return []; } });
  const results = new Map(lines.flatMap(blocks).filter((b) => b.type === 'tool_result').map((b) => [b.tool_use_id, b]));
  const out = [];
  let prompt = plain((lines.find((e) => e.type === 'user') || { message: {} }).message.content);
  lines.forEach((e, i) => {
    if (e.type !== 'assistant') return;
    const at = { created_at: e.timestamp || new Date().toISOString(), actor: base.actor, issue_id: base.issue_id };
    blocks(e).forEach((b, j) => {
      const key = id(base.agent, e.uuid || i, j);
      if (b.type === 'text' && b.text.trim()) {
        out.push({ id: key, kind: 'llm_call', ...at, model: e.message.model, ...(prompt && { prompt: clean(prompt, 4000) }), response: clean(b.text, 2000), extra: { round: base.round } });
        prompt = '';
      } else if (b.type === 'tool_use') {
        const r = results.get(b.id);
        const text = r ? plain(r.content) : '';
        const code = r && r.is_error ? Number((text.match(/^(?:Error: )?Exit code (\d+)/) || [])[1] || 1) : 0;
        out.push({ id: key, kind: 'tool_call', ...at, tool_name: b.name, exit_code: r ? code : -1, ...(code && { error: clean(text, 600) }),
          extra: { round: base.round, input: clean(b.input && (b.input.command || b.input.file_path) ? b.input.command || b.input.file_path : JSON.stringify(b.input || {}), 500), output: clean(text, 600) } });
      }
    });
  });
  return out;
}

function hook(input) {
  const role = String(input.agent_type || '').replace(/^roles:/, '');
  const text = fs.readFileSync(input.agent_transcript_path, 'utf8');
  const first = text.split('\n').flatMap((l) => { try { return [JSON.parse(l)]; } catch { return []; } }).find((e) => e.type === 'user');
  const prompt = plain(first.message.content);
  const n = (prompt.match(/^ISSUE: #(\d+)/m) || [])[1];
  const wt = ((prompt.match(/^WORKTREE: (.+)$/m) || [])[1] || '').trim();
  if (!n || !path.basename(wt).startsWith(`${n}-`) || !fs.existsSync(wt)) return;
  const status = path.join(wt, 'work', n, 'status.md');
  const rounds = fs.existsSync(status) ? [...fs.readFileSync(status, 'utf8').matchAll(new RegExp(`^- \\S+ ${role} round (\\d+) dispatched`, 'gm'))] : [];
  const known = new Set(load(wt, n).map((e) => e.id));
  append(wt, n, entries(text, { agent: input.agent_id, actor: role, issue_id: n, round: rounds.length ? Number(rounds.pop()[1]) : 1 }).filter((e) => !known.has(e.id)));
  for (const f of fs.readdirSync(dir(wt))) {
    const p = path.join(dir(wt), f);
    if (Date.now() - fs.statSync(p).mtimeMs > KEEP_DAYS * 864e5) fs.rmSync(p);
  }
}

const short = (e) => e.id.slice(0, 12); // int- and 8 hex: enough within one item

// Same command, same role, nothing edited in between.
function repeats(list) {
  const seen = new Map();
  const out = [];
  for (const e of list.filter((x) => x.kind === 'tool_call')) {
    if (/^(Edit|Write|MultiEdit|NotebookEdit)$/.test(e.tool_name)) { seen.clear(); continue; }
    const key = `${e.actor} ${e.tool_name} ${e.extra.input}`;
    const ids = seen.get(key) || seen.set(key, []).get(key);
    ids.push(short(e));
    if (ids.length === 2) out.push([e, ids]);
  }
  return out.map(([e, ids]) => `- ${e.actor} ${e.tool_name} ×${ids.length} [${ids.join(' ')}]: ${cut(e.extra.input, 120)}`);
}

function digestText(list) {
  const render = (outLen) => {
    let run = '';
    return list.filter((e) => e.kind !== 'label').flatMap((e) => {
      const head = `## ${e.actor} round ${e.extra.round}`;
      const lines = head === run ? [] : [`\n${head}`];
      run = head;
      const one = (t, n) => cut(t.replace(/\s+/g, ' '), n);
      if (e.prompt) lines.push(`prompt: ${one(e.prompt, 600)}`);
      if (e.kind === 'llm_call') lines.push(`[${short(e)}] says: ${one(e.response, Math.max(120, outLen * 2))}`);
      else lines.push(`[${short(e)}] ${e.tool_name}${e.exit_code > 0 ? ` EXIT ${e.exit_code}` : ''}: ${one(e.extra.input, Math.max(100, outLen))}${outLen && e.extra.output ? ` → ${one(e.extra.output, e.exit_code > 0 ? outLen * 2 : outLen)}` : ''}`);
      return lines;
    }).join('\n');
  };
  const rep = repeats(list);
  const top = rep.length ? `# Repeated without an edit in between\n${rep.join('\n')}\n` : '';
  for (const len of [300, 120, 0]) { const t = top + render(len); if (t.length <= DIGEST_MAX || !len) return cut(t, DIGEST_MAX); }
}

function digest(wt, n, base) {
  const list = load(wt, n);
  if (!list.some((e) => e.kind !== 'label')) return null;
  const out = [path.join(dir(wt), `${n}.digest.md`), path.join(dir(wt), `${n}.diff`)];
  fs.writeFileSync(out[0], digestText(list), { mode: 0o600 });
  fs.writeFileSync(out[1], cut(mask(git(wt, 'diff', base, 'HEAD', '--', '.', ':!work', ':!.kitchen')), DIFF_MAX), { mode: 0o600 });
  return out;
}

// verdicts: [{scorer, verdict, role, ids, reason}]. A fail must point at real entries, or it counts as insufficient.
function label(wt, n, verdicts) {
  const list = load(wt, n).filter((e) => e.kind !== 'label');
  const checked = verdicts.map((v) => {
    const found = v.ids.map((i) => list.find((e) => e.id.startsWith(i))).filter(Boolean);
    const ok = v.verdict !== 'fail' || (found.length && found.length === v.ids.length);
    return { ...v, ids: found.map((e) => e.id), verdict: ok ? v.verdict : 'insufficient', reason: mask(ok ? v.reason : `no such trace entry: ${v.reason}`) };
  });
  append(wt, n, checked.filter((v) => v.verdict !== 'insufficient').flatMap((v) => (v.ids.length ? v.ids : [(list[0] || {}).id]).map((parent) => ({
    id: id(parent, v.scorer, Date.now()), kind: 'label', created_at: new Date().toISOString(), actor: 'taster', issue_id: String(n), parent_id: parent,
    label: v.verdict === 'fail' ? 'bad' : 'good', reason: v.reason, extra: { scorer: v.scorer } }))));
  return checked;
}

module.exports = { mask, entries, hook, load, repeats, digestText, digest, label };

if (require.main === module) {
  const [cmd, wt, n] = process.argv.slice(2);
  if (cmd === 'hook') { try { hook(JSON.parse(fs.readFileSync(0, 'utf8'))); } catch { /* a trace is never worth a failed session */ } } else if (cmd === 'digest' && wt && /^\d+$/.test(n || '')) {
    const status = fs.readFileSync(path.join(wt, 'work', n, 'status.md'), 'utf8');
    console.log((digest(wt, n, status.match(/\bbase: *(\S+)/)[1]) || ['no trace']).join('\n'));
  } else { console.error('usage: trace.js hook | digest <worktree> <issue>'); process.exit(1); }
}
