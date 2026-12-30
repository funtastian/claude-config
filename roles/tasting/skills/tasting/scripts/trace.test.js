const test = require('node:test');
const assert = require('node:assert');
const { execFileSync, spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { mask, hook, load, repeats, digestText, digest, label } = require('./trace.js');
const { hooks } = require('../../../../hooks/hooks.json');

function item() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'trace-'));
  const wt = path.join(root, '5-fix');
  fs.mkdirSync(path.join(wt, 'work/5'), { recursive: true });
  const git = (...a) => execFileSync('git', ['-C', wt, ...a], { encoding: 'utf8' });
  git('init', '-q'); git('config', 'user.name', 'T'); git('config', 'user.email', 't@example.com');
  fs.writeFileSync(path.join(wt, 'app.js'), 'one\n'); git('add', '-A'); git('commit', '-q', '-m', 'a');
  const base = git('rev-parse', 'HEAD').trim();
  fs.writeFileSync(path.join(wt, 'app.js'), 'two\n');
  fs.writeFileSync(path.join(wt, 'work/5/status.md'), `base: ${base}\n- 2026-01-01 dev round 1 dispatched at x\n- 2026-01-01 dev round 2 dispatched at y\n`);
  git('add', '-A'); git('commit', '-q', '-m', 'b');
  return { root, wt, base };
}

let uid = 0;
const say = (text) => ({ type: 'assistant', uuid: `u${++uid}`, timestamp: '2026-01-01T00:00:00Z', message: { model: 'opus', content: [{ type: 'thinking', thinking: 'private' }, { type: 'text', text }] } });
const tool = (name, input, content, is_error = false) => { const id = `t${++uid}`; return [
  { type: 'assistant', uuid: `u${uid}`, timestamp: '2026-01-01T00:00:01Z', message: { model: 'opus', content: [{ type: 'tool_use', id, name, input }] } },
  { type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: id, is_error, content: [{ type: 'text', text: content }] }] } }]; };

function stop(k, lines, agent = 'a1') {
  const f = path.join(k.root, `${agent}.jsonl`);
  fs.writeFileSync(f, `${lines.map((l) => JSON.stringify(l)).join('\n')}\nnot json\n`);
  return { agent_type: 'roles:dev', agent_id: agent, agent_transcript_path: f };
}
const prompt = (k) => ({ type: 'user', message: { content: `ISSUE: #5 (spec: x)\nWORKTREE: ${k.wt}\nBASE: ${k.base}` } });

test('a role run becomes entries in the Beads format; a second stop adds only what is new', () => {
  const k = item();
  const run = [prompt(k), say('Reading.'), ...tool('Bash', { command: 'pytest -q' }, 'Exit code 2\nboom', true), ...tool('Read', { file_path: 'app.js' }, 'one')];
  hook(stop(k, run)); hook(stop(k, run));
  const l = load(k.wt, 5);
  assert.deepStrictEqual(l.map((e) => [e.kind, e.tool_name, e.exit_code]), [['llm_call', undefined, undefined], ['tool_call', 'Bash', 2], ['tool_call', 'Read', 0]]);
  assert.match(l[0].id, /^int-[0-9a-f]{32}$/);
  assert.deepStrictEqual([l[0].issue_id, l[0].actor, l[0].model, l[0].response, l[0].extra.round], ['5', 'dev', 'opus', 'Reading.', 2]);
  assert.match(l[0].prompt, /^ISSUE: #5/);
  assert.match(l[1].error, /boom/);
  assert.ok(!JSON.stringify(l).includes('private'), 'thinking is not recorded');
  hook(stop(k, [...run, say('Done.')]));
  assert.strictEqual(load(k.wt, 5).length, 4);
  assert.ok(!execFileSync('git', ['-C', k.wt, 'status', '--porcelain'], { encoding: 'utf8' }).trim(), 'nothing lands in the worktree');
});

test('secrets are masked, ordinary text is not', () => {
  for (const s of ['ghp_abcdefghijklmnopqrstuvwxyz123456', 'Authorization: Bearer abcdefghijklmnop123', 'https://me:hunter22@host/x', 'API_KEY="s3cr3tvalue"', '"password": "hunter22"', '-----BEGIN RSA PRIVATE KEY-----\nMIIabc\n-----END RSA PRIVATE KEY-----']) {
    assert.match(mask(s), /\[secret\]/, s);
    assert.ok(!/hunter22|s3cr3tvalue|MIIabc|abcdefghijklmnop/.test(mask(s)), s);
  }
  assert.strictEqual(mask('the tokenizer splits tokens; 24K tokens used'), 'the tokenizer splits tokens; 24K tokens used');
});

test('repeats: same command by the same role with no edit in between', () => {
  const k = item();
  hook(stop(k, [prompt(k), ...tool('Bash', { command: 'pytest -q' }, 'ok'), ...tool('Bash', { command: 'pytest -q' }, 'ok'), ...tool('Edit', { file_path: 'a' }, ''), ...tool('Bash', { command: 'pytest -q' }, 'ok'), ...tool('Bash', { command: 'ls' }, '')]));
  const r = repeats(load(k.wt, 5));
  assert.strictEqual(r.length, 1);
  assert.match(r[0], /^- dev Bash ×2 \[int-\w{8} int-\w{8}\]: pytest -q$/);
});

test('digest: short, with ids and the diff without records; none without a trace', () => {
  const k = item();
  assert.strictEqual(digest(k.wt, 5, k.base), null);
  hook(stop(k, [prompt(k), ...Array.from({ length: 400 }, (_, i) => tool('Bash', { command: `cmd ${i} ${'x'.repeat(300)}` }, 'y'.repeat(600))).flat()]));
  const [t, d] = digest(k.wt, 5, k.base).map((f) => fs.readFileSync(f, 'utf8'));
  assert.ok(t.length <= 40100, `${t.length}`);
  assert.match(t, /## dev round 2\n[\s\S]*\[int-\w{8}\] Bash: cmd 0/);
  assert.match(d, /\+two/); assert.ok(!d.includes('status.md'));
  assert.match(digestText(load(k.wt, 5).slice(0, 2)), /cmd 0/);
});

test('verdicts become label entries; an invented or missing trace entry makes a fail insufficient', () => {
  const k = item();
  hook(stop(k, [prompt(k), ...tool('Bash', { command: 'pytest -q' }, 'ok')]));
  const [e] = load(k.wt, 5);
  const v = (scorer, verdict, ids) => ({ scorer, verdict, role: 'dev', ids, reason: 'why' });
  const out = label(k.wt, 5, [v('repeated-work', 'fail', [e.id.slice(0, 12)]), v('bloat', 'fail', ['int-deadbeef']), v('unsafe', 'fail', []), v('spec-gap', 'pass', []), v('regression', 'insufficient', [])]);
  assert.deepStrictEqual(out.map((x) => x.verdict), ['fail', 'insufficient', 'insufficient', 'pass', 'insufficient']);
  const labels = load(k.wt, 5).filter((x) => x.kind === 'label');
  assert.deepStrictEqual(labels.map((x) => [x.label, x.parent_id, x.extra.scorer]), [['bad', e.id, 'repeated-work'], ['good', e.id, 'spec-gap']]);
  assert.strictEqual(load(k.wt, 5)[0].id, e.id, 'append-only');
});

test('the hook command never fails a session, and ignores runs that are not items', () => {
  const k = item();
  for (const input of ['', '{}', JSON.stringify(stop(k, [{ type: 'user', message: { content: 'hello' } }]))]) {
    const r = spawnSync(process.execPath, [path.join(__dirname, 'trace.js'), 'hook'], { input, encoding: 'utf8' });
    assert.deepStrictEqual([r.status, r.stdout, r.stderr], [0, '', '']);
  }
  assert.deepStrictEqual(load(k.wt, 5), []);
  const [h] = hooks.SubagentStop;
  for (const r of ['ba', 'dev', 'reviewer']) assert.match(`roles:${r}`, new RegExp(h.matcher));
  for (const r of ['roles:taster', 'roles:po', 'Explore']) assert.doesNotMatch(r, new RegExp(h.matcher));
});
