// Structure test for the roles plugin. Run: node --test roles/
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const root = __dirname;
const plugin = JSON.parse(fs.readFileSync(path.join(root, '.claude-plugin', 'plugin.json'), 'utf8'));

function frontmatter(file) {
  const text = fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
  const m = text.match(/^---\n([\s\S]*?)\n---\n/);
  assert.ok(m, `${file}: frontmatter missing`);
  const fm = {};
  for (const line of m[1].split('\n')) {
    const i = line.indexOf(':');
    if (i > 0) fm[line.slice(0, i).trim()] = line.slice(i + 1).trim();
  }
  return fm;
}

test('plugin lists the ba agent', () => {
  assert.ok(plugin.agents.includes('./ba/agent.md'));
});

for (const rel of plugin.agents) {
  test(`agent ${rel}`, () => {
    const file = path.join(root, rel);
    assert.ok(fs.existsSync(file), 'file exists');
    const fm = frontmatter(file);
    for (const key of ['name', 'model', 'tools']) assert.ok(fm[key], `frontmatter has ${key}`);
    assert.ok(fs.readFileSync(file, 'utf8').length < 12000, 'under 12,000 chars');
  });
}

test('ba frontmatter', () => {
  const fm = frontmatter(path.join(root, 'ba', 'agent.md'));
  assert.strictEqual(fm.name, 'ba');
  assert.strictEqual(fm.model, 'opus');
  assert.strictEqual(fm.effort, 'high');
  assert.strictEqual(fm.tools, 'Read, Grep, Glob, Write');
  assert.strictEqual(fm.omitClaudeMd, 'true');
});

test('third-party attribution for ba sources', () => {
  const tp = fs.readFileSync(path.join(root, 'THIRD_PARTY.md'), 'utf8');
  for (const w of ['grilling', 'to-spec', 'clarify']) assert.ok(tp.includes(w), w);
  assert.ok(fs.existsSync(path.join(root, 'licenses', 'speckit.MIT.txt')));
});

test('plugin lists the tester agent', () => {
  assert.ok(plugin.agents.includes('./tester/agent.md'));
});

test('tester frontmatter and return block', () => {
  const file = path.join(root, 'tester', 'agent.md');
  const fm = frontmatter(file);
  assert.strictEqual(fm.name, 'tester');
  assert.strictEqual(fm.model, 'sonnet');
  assert.strictEqual(fm.tools, 'Read, Edit, Write, Bash, Grep, Glob');
  const text = fs.readFileSync(file, 'utf8');
  for (const w of ['STATUS: pass | fail', 'CRITERIA:', 'ADDED:', 'work/<n>/test.md']) assert.ok(text.includes(w), w);
  assert.ok(fs.existsSync(path.join(root, 'tester', 'ref', 'coverage.md')));
});

test('SM puts the tester between dev and reviewer and reviewer reads test.md', () => {
  const sm = fs.readFileSync(path.join(root, 'sm', 'skills', 'sm', 'SKILL.md'), 'utf8');
  assert.ok(sm.includes('Dev → Tester → Reviewer'));
  assert.ok(sm.includes('roles:tester'));
  assert.ok(fs.readFileSync(path.join(root, 'reviewer', 'agent.md'), 'utf8').includes('test.md'));
});

test('third-party attribution for tester source', () => {
  const tp = fs.readFileSync(path.join(root, 'THIRD_PARTY.md'), 'utf8');
  assert.ok(tp.includes('pr-test-analyzer'));
  assert.ok(fs.readFileSync(path.join(root, 'tester', 'ref', 'coverage.md'), 'utf8').split('\n')[0].includes('pr-test-analyzer'));
});

test('plugin lists the explorer and architect agents', () => {
  assert.ok(plugin.agents.includes('./explorer/agent.md'));
  assert.ok(plugin.agents.includes('./architect/agent.md'));
});

test('explorer frontmatter', () => {
  const fm = frontmatter(path.join(root, 'explorer', 'agent.md'));
  assert.strictEqual(fm.name, 'explorer');
  assert.strictEqual(fm.model, 'haiku');
  assert.strictEqual(fm.tools, 'Read, Grep, Glob, Write');
  const text = fs.readFileSync(path.join(root, 'explorer', 'agent.md'), 'utf8');
  for (const w of ['work/<n>/explore.md', '## Out of scope']) assert.ok(text.includes(w), w);
});

test('architect frontmatter, template and return block', () => {
  const file = path.join(root, 'architect', 'agent.md');
  const fm = frontmatter(file);
  assert.strictEqual(fm.name, 'architect');
  assert.strictEqual(fm.model, 'opus');
  assert.strictEqual(fm.effort, 'high');
  assert.strictEqual(fm.tools, 'Read, Grep, Glob, Write');
  const text = fs.readFileSync(file, 'utf8');
  for (const w of ['work/<n>/design.md', '## Options', '## Decision', '## Tasks', 'Coverage:', '## Out of scope',
    'STATUS: done | handback', 'OPTIONS:', 'TASKS:', 'COVERAGE:', 'CONFLICT:']) assert.ok(text.includes(w), w);
  for (const f of ['design.md', 'seams.md']) {
    const ref = path.join(root, 'architect', 'ref', f);
    assert.ok(fs.existsSync(ref), f);
    assert.ok(fs.readFileSync(ref, 'utf8').split(/\s+/).length < 1500, `${f} under 1,500 words`);
  }
});

test('SM lane L runs Explorer and Architect, hands back to BA once, no bridge', () => {
  const sm = fs.readFileSync(path.join(root, 'sm', 'skills', 'sm', 'SKILL.md'), 'utf8');
  assert.ok(sm.includes('BA → Explorer → Architect → Dev → Tester → Reviewer'));
  for (const w of ['roles:explorer', 'roles:architect', 'explore.md', 'design.md']) assert.ok(sm.includes(w), w);
  assert.ok(!/bridge/i.test(sm), 'no bridge wording');
});

test('third-party attribution for architect sources', () => {
  const tp = fs.readFileSync(path.join(root, 'THIRD_PARTY.md'), 'utf8');
  for (const w of ['code-architect', 'code-explorer', 'codebase-design', 'domain-modeling', 'analyze']) assert.ok(tp.includes(w), w);
  for (const f of ['design.md', 'seams.md']) {
    assert.ok(fs.readFileSync(path.join(root, 'architect', 'ref', f), 'utf8').split('\n')[0].startsWith('<!--'), f);
  }
});

test('handback round trip: BA revise mode and SM wiring', () => {
  const ba = fs.readFileSync(path.join(root, 'ba', 'agent.md'), 'utf8');
  const sm = fs.readFileSync(path.join(root, 'sm', 'skills', 'sm', 'SKILL.md'), 'utf8');
  for (const w of ['MODE `revise`', '## Revisions', 'CONFLICT']) assert.ok(ba.includes(w), `ba: ${w}`);
  for (const w of ['MODE: revise', 'CONFLICT:']) assert.ok(sm.includes(w), `sm: ${w}`);
});

test('SM unattended runs: every ask point parks with a comment, attended asks stay, README documents the start command', () => {
  const sm = fs.readFileSync(path.join(root, 'sm', 'skills', 'sm', 'SKILL.md'), 'utf8').replace(/\r\n/g, '\n');
  assert.match(sm, /## Unattended runs/);
  assert.match(sm, /never ask, never wait, never merge except through the merge gate/);
  assert.match(sm, /Park\*\* an item = .*add `needs-you`, comment/);
  // each ask point from the plan's Scope states its unattended outcome on its own line
  const points = [
    /MODE: discovery`.*Unattended: park, comment the options/,
    /A second handback: park, comment the conflict/,
    /still not n\/n: park, comment/,
    /STATUS: blocked` with questions.*Unattended: park, comment the questions/,
    /STATUS: handback` \(3 failed fixes.*park, comment the reason/,
    /`fail` after round 2: park, comment/,
    /changes-requested` in round 2: park, comment the open findings/,
  ];
  for (const re of points) assert.match(sm, re);
  // AC5 summary format and promise
  assert.match(sm, /Opened PRs \(still open, merge them yourself\)/);
  assert.match(sm, /Parked, needs you:/);
  assert.match(sm, /<promise>BACKLOG EMPTY<\/promise>/);
  // AC10
  const readme = fs.readFileSync(path.join(root, '..', 'README.md'), 'utf8');
  assert.match(readme, /\/ralph-loop:ralph-loop "\/roles:sm next unattended" --max-iterations \d+ --completion-promise "BACKLOG EMPTY"/);
  assert.match(readme, /needs-you/);
  assert.match(readme, /\*\*Off by default\.\*\* A repo opts in with `\.factory\.json`/);
});

test('README token budget: lane blocks, roles, budgets, counts, sources', () => {
  const t = fs.readFileSync(path.join(root, 'README.md'), 'utf8').replace(/\r\n/g, '\n');
  const lanes = { S: ['Dev', 'Reviewer'], M: ['BA', 'Dev', 'Tester', 'Reviewer'], L: ['BA', 'Explorer', 'Architect', 'Dev', 'Tester', 'Reviewer'] };
  for (const [lane, roles] of Object.entries(lanes)) {
    const m = t.match(new RegExp(String.raw`### Lane ${lane}\n([\s\S]*?)(?=\n###|\n\n[A-Z]|$)`));
    assert.ok(m, `lane ${lane} block`);
    const rows = m[1].split('\n').filter((l) => l.startsWith('|')).slice(2).map((l) => l.split('|').map((c) => c.trim()));
    assert.deepStrictEqual(rows.map((r) => r[1]), roles, `lane ${lane} roles`);
    for (const r of rows) {
      assert.match(r[2], /^\d+K$/, `${lane} ${r[1]} budget`);
      assert.match(r[3], /^\d+-\d+/, `${lane} ${r[1]} dispatch count`);
      assert.ok(/native|estimate/.test(r[4]), `${lane} ${r[1]} basis`);
      assert.ok(!/stand-in|\b(65|95|98|72)K/.test(r[4]), `${lane} ${r[1]} basis not a stand-in`);
    }
  }
  assert.ok(/task notification/.test(t) && t.includes('`/usage` is not available to subagents') && /Rerun check/.test(t));
});

test('SM skill logs tokens per dispatch and flags OVER BUDGET', () => {
  const sm = fs.readFileSync(path.join(root, 'sm', 'skills', 'sm', 'SKILL.md'), 'utf8');
  for (const w of ['<role> round <k> <tokens>K', 'task notification', 'OVER BUDGET', 'step 9 report', "<this skill's base directory>/../../../README.md"]) assert.ok(sm.includes(w), w);
});

test('architect files stay under the deliberate 9432-char budget (base size)', () => {
  const dir = path.join(root, 'architect');
  const files = [path.join(dir, 'agent.md'), ...fs.readdirSync(path.join(dir, 'ref')).map((f) => path.join(dir, 'ref', f))];
  const total = files.reduce((n, f) => n + fs.readFileSync(f, 'utf8').length, 0);
  assert.ok(total < 9432, `combined ${total}`);
});

test('worker frontmatter', () => {
  const fm = frontmatter(path.join(root, 'worker', 'agent.md'));
  assert.strictEqual(fm.name, 'worker');
  assert.strictEqual(fm.model, 'sonnet');
  assert.strictEqual(fm.tools, 'Read, Grep, Glob, Bash, Edit, Write');
  assert.strictEqual(fm.omitClaudeMd, 'true');
});

test('scout frontmatter', () => {
  const fm = frontmatter(path.join(root, 'scout', 'agent.md'));
  assert.strictEqual(fm.name, 'scout');
  assert.strictEqual(fm.model, 'haiku');
  assert.strictEqual(fm.tools, 'Read, Grep, Glob');
  assert.strictEqual(fm.omitClaudeMd, 'true');
});

test('worker and scout are listed and under 3,000 chars', () => {
  for (const n of ['worker', 'scout']) {
    assert.ok(plugin.agents.includes(`./${n}/agent.md`), `${n} listed`);
    assert.ok(fs.readFileSync(path.join(root, n, 'agent.md'), 'utf8').length < 3000, `${n} under 3,000 chars`);
  }
});

test('SM skill forbids general-purpose stand-ins', () => {
  const sm = fs.readFileSync(path.join(root, 'sm', 'skills', 'sm', 'SKILL.md'), 'utf8');
  assert.match(sm, /never dispatch `general-purpose`/i);
});

test('plugin lists the po agent', () => {
  assert.ok(plugin.agents.includes('./po/agent.md'));
});

test('po frontmatter, modes, checklist and return block', () => {
  const file = path.join(root, 'po', 'agent.md');
  const fm = frontmatter(file);
  assert.strictEqual(fm.name, 'po');
  assert.strictEqual(fm.model, 'sonnet');
  assert.strictEqual(fm.effort, 'medium');
  assert.strictEqual(fm.tools, 'Read, Grep, Glob, Bash, Write');
  assert.strictEqual(fm.omitClaudeMd, 'true');
  const text = fs.readFileSync(file, 'utf8');
  for (const w of ['`slice`', '`triage`', '`bootstrap`', 'Ready checklist', 'STATUS: done | blocked', 'MODE:', 'CREATED:', 'NOT READY:', 'FINDINGS:', 'scan.js', 'backlog.js', 'labels.js', 'private=true', 'No sidework', 'never public']) {
    assert.ok(text.includes(w), w);
  }
  assert.ok(text.indexOf('scan.js') < text.indexOf('private=true'), 'scan before repo creation');
});

test('po ref files exist, carry attribution and stay short', () => {
  for (const f of ['slice.md', 'triage.md']) {
    const p = path.join(root, 'po', 'ref', f);
    assert.ok(fs.existsSync(p), f);
    const t = fs.readFileSync(p, 'utf8');
    assert.ok(t.split('\n')[0].startsWith('<!-- Adapted from mattpocock/skills'), `${f}: attribution on line 1`);
    assert.ok(t.split(/\s+/).length < 1500, `${f}: under 1,500 words`);
  }
  assert.ok(fs.existsSync(path.join(root, 'po', 'ref', 'ready.md')));
});

test('PO bootstrap stops unattended before creating the repo and sets origin separately', () => {
  const po = fs.readFileSync(path.join(__dirname, 'po', 'agent.md'), 'utf8');
  assert.ok(po.includes('Unattended stop'));
  assert.ok(po.includes("first push needs the user's yes"));
  assert.ok(po.indexOf('Unattended stop') < po.indexOf('gh api user/repos'));
  assert.ok(po.includes('git remote add origin'));
  assert.ok(po.includes('in its own command'));
  assert.ok(po.includes('leave the commit local'));
  const sm = fs.readFileSync(path.join(root, 'sm', 'skills', 'sm', 'SKILL.md'), 'utf8');
  assert.ok(sm.includes('(unattended: add `UNATTENDED: yes`)'));
  assert.ok(sm.includes('append `bootstrap: <FINDINGS>` to the run file'));
  assert.ok(sm.includes('blocked at bootstrap: <reason>, needs you'));
  assert.ok(!sm.includes('unattended: park with `needs-you`'));
});

test('SM dispatches the PO for bootstrap, slice and triage', () => {
  const sm = fs.readFileSync(path.join(root, 'sm', 'skills', 'sm', 'SKILL.md'), 'utf8');
  assert.ok(sm.includes('roles:po'));
  for (const w of ['bootstrap', 'slice', 'triage']) assert.ok(sm.includes(`MODE: ${w}`), w);
  assert.ok(!sm.includes('repo bootstrap is not built yet'));
  const step1 = sm.split('## 1. Load the issue')[1].split('\n## ')[0];
  assert.ok(step1.includes('`epic`') && step1.includes('MODE: slice'), 'step 1 routes epic issues to slice');
  const step1a = sm.split('## 1a.')[1].split('\n## ')[0];
  assert.ok(/file it first as the parent[^\n]*`epic`[^\n]*MODE: slice/.test(step1a), 'step 1a files the epic before slicing');
});

test('third-party attribution for po sources', () => {
  const tp = fs.readFileSync(path.join(root, 'THIRD_PARTY.md'), 'utf8');
  for (const w of ['to-tickets', 'triage', 'po/ref/slice.md', 'po/ref/triage.md']) assert.ok(tp.includes(w), w);
});

test('plugin lists the release agent; frontmatter and return block', () => {
  assert.ok(plugin.agents.includes('./release/agent.md'));
  const file = path.join(root, 'release', 'agent.md');
  const fm = frontmatter(file);
  assert.strictEqual(fm.name, 'release');
  assert.strictEqual(fm.model, 'sonnet');
  assert.strictEqual(fm.effort, 'medium');
  assert.strictEqual(fm.tools, 'Read, Grep, Glob, Bash, Write');
  assert.strictEqual(fm.omitClaudeMd, 'true');
  const text = fs.readFileSync(file, 'utf8');
  for (const w of ['`prepare`', '`run`', 'STAGE', 'APPROVED=yes', 'STATUS: prepared | none | deployed | gate-failed', 'STAGES:', 'NOTES:', 'NEXT:', 'never run a deploy command', 'exactly one stage', 'release-gates.md', 'Added', 'Changed', 'Fixed']) {
    assert.ok(text.includes(w), w);
  }
});

test('release gates define cumulative stages, never-weaker and override rules', () => {
  const t = fs.readFileSync(path.join(root, 'release', 'ref', 'release-gates.md'), 'utf8');
  for (const w of ['dev', 'staging', 'prod', 'never weaker', 'override', 'stated reason', 'rollback', 'clean tree', 'A missing earlier stage', 'git status --porcelain']) assert.ok(t.includes(w), w);
});

test('SM dispatches release prepare after merge and gates run on a yes', () => {
  const sm = fs.readFileSync(path.join(root, 'sm', 'skills', 'sm', 'SKILL.md'), 'utf8');
  const step = sm.split('## 10. Release')[1];
  assert.ok(step, 'step 10 exists');
  for (const w of ['roles:release', 'MODE: prepare', 'MODE: run', 'APPROVED=yes', 'deploy setup', 'explicit yes', 'needs-you', 'never']) assert.ok(step.includes(w), w);
});

test('SM unattended runs dispatch every role in the foreground', () => {
  const sm = fs.readFileSync(path.join(root, 'sm', 'skills', 'sm', 'SKILL.md'), 'utf8').replace(/\r\n/g, '\n');
  const section = sm.split('## Unattended runs')[1].split('\n## ')[0];
  assert.match(section, /run_in_background: false/);
  assert.match(section, /never `cd` into a worktree/);
  assert.match(section, /`cd` back to the repo root before the pass ends/);
});

// R9: knowledge candidates into CONTEXT.md
function read(rel) {
  return fs.readFileSync(path.join(root, rel), 'utf8').replace(/\r\n/g, '\n');
}

for (const role of ['ba', 'architect', 'dev', 'tester', 'reviewer']) {
  test(`${role} writes ## Knowledge candidates without asking`, () => {
    const t = read(`${role}/agent.md`) + (role === 'architect' ? read('architect/ref/design.md') : '');
    assert.ok(t.includes('## Knowledge candidates'), 'section named');
    assert.match(t, /term or rule/i);
    assert.match(t, /one-line definition/i);
    assert.match(t, /where (it was )?seen/i);
    assert.match(t, /never ask|do not ask|without asking/i);
  });
}

for (const role of ['explorer', 'po']) {
  test(`${role} has no knowledge candidates section`, () => {
    assert.ok(!read(`${role}/agent.md`).includes('Knowledge candidates'));
  });
}

for (const role of ['ba', 'architect', 'explorer', 'tester', 'reviewer', 'dev']) {
  test(`${role} reads CONTEXT.md if it exists`, () => {
    assert.match(read(`${role}/agent.md`), /CONTEXT\.md[^\n]*(if (it exists|present)|if exists)|(if (it exists|present))[^\n]*CONTEXT\.md/i);
  });
}

test('SM collects knowledge candidates once after approve, before the PR', () => {
  const t = read('sm/skills/sm/SKILL.md');
  const i = t.indexOf('## 6. Hand over for merge');
  const sec = t.slice(t.indexOf('Knowledge candidates'), i);
  assert.ok(t.includes('Knowledge candidates'));
  assert.ok(t.indexOf('Knowledge candidates') < t.indexOf('Open the PR'), 'before opening PR');
  for (const re of [/at most 5|up to 5|max(imum)? 5/i, /accept, keep or reject/i, /one numbered question/i,
    /duplicate/i, /already in CONTEXT\.md/i, /BA, Architect, Dev, Tester, Reviewer/, /not mentioned/i,
    /appended? to CONTEXT\.md/i, /commit/i, /unattended/i, /comment/i, /never park|not park|no park/i, /lane XS/i]) {
    assert.match(sec, re, String(re));
  }
});

test('SM knowledge step: no question after changes-requested, parked, or when no candidates remain; unattended lists all as kept', () => {
  const t = read('sm/skills/sm/SKILL.md');
  const sec = t.slice(t.indexOf('## 5b.'), t.indexOf('## 6. Hand over for merge'));
  assert.ok(sec.length > 0, '5b exists');
  assert.match(sec, /never after `changes-requested`, never when parked/);
  assert.match(sec, /None left: no question, go to step 6/);
  assert.match(sec, /Unattended: never ask, never park/);
  assert.match(sec, /every candidate as kept/);
  assert.match(sec, /No accepted candidate: CONTEXT\.md is not changed/);
  assert.match(sec, /Create the file if missing/);
});

test('no plan gate: the BA decides, the SM shows the decisions and goes on, approved is set by the user only', () => {
  const ba = read('ba/agent.md') + read('ba/ref/clarify.md') + read('ba/ref/plan-template.md');
  assert.doesNotMatch(ba, /STATUS: questions|Decisions for you/);
  assert.match(ba, /## Decided for you/);
  assert.match(ba, /easiest to undo/);
  const sm = read('sm/skills/sm/SKILL.md');
  assert.doesNotMatch(sm, /STATUS: questions|checkpoint|plan approved by user/);
  const sec = sm.slice(sm.indexOf('## 2b. BA'), sm.indexOf('## 2c.'));
  assert.match(sec, /`work\/<n>\/plan\.md` already exists/);
  assert.match(sec, /Never wait for a yes/);
  assert.match(sec, /never park for a plan/);
  assert.match(sec, /Only the user sets it: never add it yourself/);
  assert.match(sec, /<!-- roles -->/);
  assert.match(sm, /section `## Decided for you` with each decision/);
  assert.match(sm, /push the item branch \(never the default branch\) so another machine/);
});

test('PR triage runs on open, on hold and once per next run', () => {
  const sm = read('sm/skills/sm/SKILL.md');
  assert.ok(sm.split('pr-triage.js R').length - 1 >= 4);
  assert.match(sm, /never a task: do not fix or merge a PR because of it/);
});

test('factory skills: listed, user-invoked, attributed, reachable from the roles', () => {
  assert.ok(plugin.skills.includes('./factory/skills/'));
  for (const n of ['create-verification-skill', 'correct', 'eval-prompt']) {
    const file = path.join(root, 'factory', 'skills', n, 'SKILL.md');
    const fm = frontmatter(file);
    assert.strictEqual(fm.name, n);
    assert.strictEqual(fm['disable-model-invocation'], 'true');
    const t = read(`factory/skills/${n}/SKILL.md`);
    assert.match(t, /Adapted from cursor\/plugins \(pstack/);
    assert.ok(t.split(/\s+/).length < 900, `${n} is short`);
    assert.ok(read('THIRD_PARTY.md').includes(`factory/skills/${n}/SKILL.md`));
  }
  assert.ok(fs.existsSync(path.join(root, 'licenses', 'pstack.MIT.txt')));
  assert.match(read('tester/agent.md'), /\.claude\/skills\/verify-\*\/SKILL\.md/);
  assert.match(read('dev/agent.md'), /Make \.\.\. impossible.*factory\/skills\/correct\/SKILL\.md/);
  assert.match(read('sm/skills/sm/SKILL.md'), /Make <mistake> impossible/);
});

test('merge gate: the script decides, every outcome is handled, held categories are listed', () => {
  const sm = read('sm/skills/sm/SKILL.md');
  const sec = sm.slice(sm.indexOf('## 6b. Merge gate'), sm.indexOf('## 7. Lane XS'));
  assert.match(sec, /merge-gate\.js R <pr> <n> <lane>/);
  assert.match(sec, /never merge any other way/);
  for (const w of ['`MERGED <sha>`', '`HOLD <reasons>`', '`PENDING <reason>`', 'non-zero exit', '.factory.json', 'needs-you']) assert.ok(sec.includes(w), w);
  for (const w of ['auth, security and secrets', 'database migrations and data deletion', 'dependencies', 'CI and factory rules']) assert.ok(sec.includes(w), w);
});

// #67: shared lean standard
const leanRoles = ['ba', 'explorer', 'architect', 'dev', 'tester', 'reviewer'];

test('lean standard is one short file with the five sections and the scope guard', () => {
  const t = read('ref/lean.md');
  assert.ok(t.split(/\s+/).length < 1500, 'under 1,500 words');
  for (const h of ['## Simplicity', '## Reuse', '## Docs', '## Performance and memory', '## UX']) assert.ok(t.includes(h), h);
  assert.match(t, /only where the issue touches/i);
  assert.match(t, /nothing beyond the acceptance criteria/i);
  assert.match(t, /loading, empty and error/i);
  assert.match(t, /2 to 4 times/i);
});

for (const role of leanRoles) {
  test(`${role} points to the lean standard without copying it`, () => {
    const t = read(`${role}/agent.md`);
    assert.ok(t.includes('${CLAUDE_PLUGIN_ROOT}/ref/lean.md'), 'references lean.md');
    assert.ok(!t.includes('## Simplicity') && !t.includes('## UX'), 'no copied sections');
  });
}

test('lean steps of BA, Explorer, Architect, Dev, Tester and Reviewer', () => {
  assert.match(read('ba/agent.md'), /loading, empty or error/i);
  assert.match(read('ba/agent.md'), /criterion with a number/i);
  assert.match(read('explorer/agent.md'), /already does part/i);
  assert.match(read('explorer/agent.md'), /## Reuse/);
  assert.match(read('architect/agent.md'), /reuse/i);
  assert.match(read('dev/agent.md'), /dead code/i);
  assert.match(read('dev/agent.md'), /reuse/i);
  assert.match(read('tester/agent.md'), /stated number/i);
  const r = read('reviewer/agent.md') + read('reviewer/ref/review.md');
  assert.match(r, /\*\*Lean\*\*/);
  assert.match(read('reviewer/ref/review.md'), /## Lean axis/);
  assert.match(read('reviewer/ref/review.md'), /already in the repo/i);
});

test('PO ready checklist names human-step, when to set it, and an example (#98)', () => {
  const t = fs.readFileSync(path.join(root, 'po', 'ref', 'ready.md'), 'utf8');
  assert.match(t, /`human-step`/);
  assert.match(t, /step only the user can do/);
  assert.match(t, /entering a secret|logging into an account|checking a device/);
});

test('SM skill says next skips human-step in unattended runs only (#98)', () => {
  const sm = fs.readFileSync(path.join(root, 'sm', 'skills', 'sm', 'SKILL.md'), 'utf8');
  assert.match(sm, /`human-step`[^)]*unattended only/);
});

test('findings become issues, not fix rounds (#116)', () => {
  const rev = read('reviewer/agent.md');
  assert.match(rev, /no blocking \(Critical or Important\) findings, even if Minor notes/);
  assert.match(rev, /Maintainability, smell and lean problems in the changed code go under `## Out of scope`/);
  assert.match(read('reviewer/ref/review.md'), /not blocking: list it under Out of scope/);
  const dev = read('dev/agent.md');
  assert.match(dev, /leave Minor notes and Tester gaps rated under 7 unfixed/);
  assert.doesNotMatch(dev, /Minor only if trivial/);
  const sm = read('sm/skills/sm/SKILL.md');
  const s8 = sm.slice(sm.indexOf('## 8. File findings'), sm.indexOf('## 9. Report'));
  assert.match(s8, /Minor notes and Tester gaps rated under 7 are not filed/);
  assert.match(s8, /current item's milestone if open; else the oldest open milestone whose title contains "polish" or "fix"/);
  assert.match(sm.slice(sm.indexOf('## 9. Report'), sm.indexOf('## 10.')), /filed without a milestone/);
  assert.match(sm.slice(sm.indexOf('## 11.')), /through step 8/);
});
