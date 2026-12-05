// Issue #13: what the roles replace is gone from hook output, cloud settings and global rules.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const root = path.join(__dirname, '..');
const read = (...p) => fs.readFileSync(path.join(root, ...p), 'utf8');

test('AC2: session hook has no Backlog line but keeps git and /roles:sm lines', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rr-'));
  execFileSync('git', ['init', '-q'], { cwd: dir });
  fs.writeFileSync(path.join(dir, 'BACKLOG.md'), '- [ ] first open item\n- [ ] second\n');
  const out = execFileSync('node', [path.join(__dirname, 'session-context.js')], {
    input: JSON.stringify({ cwd: dir }), encoding: 'utf8',
  });
  assert.ok(!/^Backlog:/m.test(out), out);
  assert.match(out, /^Git: branch /m);
  assert.match(out, /^Work requests → \/roles:sm/m);
});

test('AC1: cloud settings are valid JSON without an ExitPlanMode hook, other hooks kept', () => {
  const raw = read('cloud', 'settings.json');
  const s = JSON.parse(raw);
  assert.ok(!/ExitPlanMode/.test(raw));
  assert.ok(s.hooks.PreToolUse.length >= 1);
  assert.ok(s.hooks.UserPromptSubmit.length >= 1);
  assert.ok(s.hooks.SessionStart.length >= 1);
  assert.ok(s.statusLine);
});

test('AC1/AC2: README no longer mentions removed items', () => {
  const r = read('README.md');
  assert.ok(!/ExitPlanMode/.test(r));
  assert.ok(!/next BACKLOG item/.test(r));
});

const rules = read('global', 'CLAUDE.md');
const section = (name) => {
  const parts = rules.split(/^(?=## )/m).filter((x) => x.startsWith(`## ${name}`));
  assert.strictEqual(parts.length, 1, `section ${name}`);
  return parts[0];
};

test('AC3: Roles section present, no Planning/Preferred workflows heading, no /goal', () => {
  assert.match(rules, /^## Roles/m);
  assert.ok(!/^#+ .*(Planning|Preferred workflows)/mi.test(rules));
  assert.ok(!rules.includes('/goal'));
});

test('AC4: no superpowers or mattpocock-skills', () => {
  assert.ok(!/superpowers/i.test(rules));
  assert.ok(!/mattpocock-skills/i.test(rules));
});

test('AC5: Worktrees keeps triggers, scoped outside SM, no SM steps, under 7 lines', () => {
  const w = section('Worktrees');
  assert.match(w, /two or more independent/);
  assert.match(w, /risky or experimental/);
  assert.match(w, /keep working in the main tree/);
  assert.match(w, /outside the SM/);
  assert.match(w, /SM item already gets its own worktree/);
  assert.ok(!/merge|remove/i.test(w.split('\n').slice(1).join('\n')));
  assert.ok(w.trimEnd().split('\n').length < 7);
});

test('AC6: Model keeps tiers and says role agents carry their own model', () => {
  const m = section('Model');
  for (const t of ['`haiku`', '`sonnet`', '`opus`']) assert.ok(m.includes(t), t);
  assert.match(m, /Role agents \(`roles:\*`\) carry their own model/);
  assert.match(m, /no model choice at spawn/);
});
