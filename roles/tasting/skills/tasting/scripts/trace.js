#!/usr/bin/env node
// Traces of role runs, in the entry format of Beads' interactions.jsonl: append-only, one event per line.
// Kept whole in <git common dir>/kitchen-traces/<issue>.jsonl on this machine; pack() makes the short, masked version for the judge.
// Usage: node trace.js hook   (SubagentStop hook, JSON on stdin; never fails the session)
const { execFileSync } = require('node:child_process');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const DIGEST_MAX = 20000; // chars; about 2 per token, so the judge reads some 17K tokens in all
const DIFF_MAX = 12000;
const KEEP_DAYS = 90;

const SECRETS = [
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(-----END [A-Z ]*PRIVATE KEY-----|$)/g, '[secret]'],
  [/\b(gh[pousr]_\w{20,}|github_pat_\w{20,}|sk-[\w-]{16,}|AKIA[0-9A-Z]{16}|xox[abprs]-[\w-]{10,}|eyJ[\w-]{10,}\.[\w-]{10,}\.[\w-]+)/g, '[secret]'],
  [/\b(bearer|basic)\s+[\w.~+/=-]{12,}/gi, '$1 [secret]'],
  [/(\/\/[^/\s:@]+:)[^/\s@]+@/g, '$1[secret]@'],
  [/((?:password|passwd|secret|token|api[_-]?key|private[_-]?key|credential)s?["']?\s*[=:]\s*["']?)[^\s"',;]{6,}/gi, '$1[secret]'],
];
const hasSecret = (t) => SECRETS.slice(0, 4).some(([re]) => t.search(re) >= 0); // without the last one, which also matches ordinary code
const mask = (t) => SECRETS.reduce((s, [re, to]) => s.replace(re, to), t);
const cut = (t, n) => (t.length > n ? `${t.slice(0, Math.ceil(n / 2))} […] ${t.slice(-Math.floor(n / 2))}` : t);
const clean = (t, n) => cut(mask(String(t || '')).trim(), n);
// The same two long paths stood in every command: they cost most of the trace, and cutting them hid a mistyped one from the judge.
const PLUGIN = /[^\s'"=]*[\\/]\.claude[\\/]plugins[\\/](?:synced[\\/][^\\/\s]+[\\/]roles|cache[\\/][^\\/\s]+[\\/]roles[\\/][^\\/\s'";:)]+)(?=[\\/\s'";:)]|$)/g;
const shorten = (t, wt) => String(t || '').replaceAll(wt || '\0', '.').replace(PLUGIN, '<plugin>').replace(/^cd \.(?:\/)? *(?:&&|;) */, '');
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

const inputOf = (i) => i.command || i.message || (i.file_path ? [i.file_path, i.offset && `from ${i.offset}`, i.limit && `${i.limit} lines`].filter(Boolean).join(' ') : JSON.stringify(i));
// The lines of an output that say how it went; commands often pipe to tail, so the exit code does not.
// Lines that start like Markdown are a role's notes being read, not a result.
const signal = (t) => t.split('\n').filter((l) => !/^\s*[-*#|>`]/.test(l) && /^(PASS|FAIL)(ED)?\b|\b\d+ (passed|failed)\b|\b\w*Error: |not found|No such file|denied|^fatal:/.test(l)).slice(0, 6).join(' / ');

function entries(transcript, base) {
  const lines = transcript.split('\n').flatMap((l) => { try { return [JSON.parse(l)]; } catch { return []; } });
  const results = new Map(lines.flatMap(blocks).filter((b) => b.type === 'tool_result').map((b) => [b.tool_use_id, b]));
  const clip = (t, n) => clean(shorten(t, base.wt), n);
  const out = [];
  let prompt = plain((lines.find((e) => e.type === 'user') || { message: {} }).message.content);
  lines.forEach((e, i) => {
    if (e.type !== 'assistant') return;
    const at = { created_at: e.timestamp || new Date().toISOString(), actor: base.actor, issue_id: base.issue_id };
    blocks(e).forEach((b, j) => {
      const key = id(base.agent, e.uuid || i, j);
      if (b.type === 'text' && b.text.trim()) {
        out.push({ id: key, kind: 'llm_call', ...at, model: e.message.model, ...(prompt && { prompt: clip(prompt, 4000) }), response: clip(b.text, 2000), extra: { round: base.round } });
        prompt = '';
      } else if (b.type === 'tool_use') {
        const r = results.get(b.id);
        const text = r ? plain(r.content) : '';
        const code = r && r.is_error ? Number((text.match(/^(?:Error: )?Exit code (\d+)/) || [])[1] || 1) : 0;
        out.push({ id: key, kind: 'tool_call', ...at, tool_name: b.name, exit_code: r ? code : -1, ...(code && { error: clip(text, 600) }),
          extra: { round: base.round, input: clip(inputOf(b.input || {}), 500), output: clip(text, 600), signal: clip(signal(text), 300) } });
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
  append(wt, n, entries(text, { agent: input.agent_id, actor: role, issue_id: n, wt, round: rounds.length ? Number(rounds.pop()[1]) : 1 }).filter((e) => !known.has(e.id)));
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

const READS = /^(Read|Grep|Glob)$/; // what a file said does not matter, that it was read does
function digestText(list) {
  const render = ([inLen, outLen]) => {
    let run = '';
    const one = (t, n) => cut(t.replace(/\s+/g, ' '), n);
    return list.flatMap((e) => {
      const head = `## ${e.actor} round ${e.extra.round}`;
      const lines = head === run ? [] : [`\n${head}`];
      run = head;
      if (e.kind === 'llm_call') return [...lines, `[${short(e)}] says: ${one(e.response, inLen)}`];
      const out = e.exit_code > 0 ? e.error : READS.test(e.tool_name) ? '' : e.extra.signal;
      return [...lines, `[${short(e)}] ${e.tool_name}${e.exit_code > 0 ? ` EXIT ${e.exit_code}` : ''}: ${one(e.extra.input, inLen)}${out ? ` → ${one(out, outLen)}` : ''}`];
    }).join('\n');
  };
  const rep = repeats(list);
  const top = rep.length ? `# Repeated without an edit in between\n${rep.join('\n')}\n` : '';
  const sizes = [[400, 300], [240, 200], [160, 150], [100, 100]].map((x) => top + render(x));
  return cut(sizes.find((t) => t.length <= DIGEST_MAX) || sizes.pop(), DIGEST_MAX);
}

function pack(wt, n, base) {
  const list = load(wt, n);
  return list.length ? { trace: digestText(list), diff: cut(mask(git(wt, 'diff', '-U1', base, 'HEAD', '--', '.', ':!work', ':!.kitchen')), DIFF_MAX) } : null;
}

module.exports = { mask, hasSecret, entries, hook, load, repeats, digestText, pack };

if (require.main === module) {
  if (process.argv[2] !== 'hook') { console.error('usage: trace.js hook'); process.exit(1); }
  try { hook(JSON.parse(fs.readFileSync(0, 'utf8'))); } catch { /* a trace is never worth a failed session */ }
}
