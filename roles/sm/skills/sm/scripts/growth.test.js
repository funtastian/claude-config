const test = require('node:test');
const assert = require('node:assert');
const { itemStarts, formatGrowth } = require('./growth.js');

const user = (text) => JSON.stringify({ type: 'user', message: { role: 'user', content: text } });
const userBlocks = (text) => JSON.stringify({ type: 'user', message: { role: 'user', content: [{ type: 'text', text }] } });
const asst = (i, cr = 0, cc = 0) => JSON.stringify({
  type: 'assistant',
  message: { role: 'assistant', usage: { input_tokens: i, cache_read_input_tokens: cr, cache_creation_input_tokens: cc } },
});

test('input tokens are read at the first assistant turn after each /roles:sm prompt', () => {
  const lines = [user('hello'), asst(5), user('/roles:sm next unattended'), asst(10, 1000, 500), asst(9, 9999),
    userBlocks('/roles:sm next unattended'), asst(20, 30000, 0)];
  assert.deepStrictEqual(itemStarts(lines.join('\n')), [1510, 30020]);
});

test('malformed lines and missing usage are skipped', () => {
  const lines = ['not json', user('/roles:sm next'), JSON.stringify({ type: 'assistant', message: {} }), asst(7)];
  assert.deepStrictEqual(itemStarts(lines.join('\n')), [7]);
});

test('growth per item, average and verdict against 25k', () => {
  const out = formatGrowth([1000, 21000, 71000]);
  assert.match(out, /item 1: 1000/);
  assert.match(out, /item 3: 71000 \(\+50000\)/);
  assert.match(out, /average growth: 35000/);
  assert.match(out, /notable/);
  assert.doesNotMatch(out, /not notable/);
  assert.match(formatGrowth([1000, 2000]), /not notable/);
});

test('fewer than two items gives no verdict', () => {
  assert.match(formatGrowth([1000]), /need at least 2 items/);
  assert.match(formatGrowth([]), /no \/roles:sm item starts/);
});

const raw = (o) => JSON.stringify(o);

test('isMeta, task-notification and compaction-summary entries are not item starts', () => {
  const lines = [
    raw({ type: 'user', isMeta: true, message: { content: '(Re-invocation of /roles:sm next unattended)' } }), asst(1),
    user('<task-notification>agent for /roles:sm finished</task-notification>'), asst(2),
    raw({ type: 'user', isCompactSummary: true, message: { content: 'Summary: ran /roles:sm #3' } }), asst(3),
    user('/roles:sm #4'), asst(100),
  ];
  assert.deepStrictEqual(itemStarts(lines.join('\n')), [100]);
});

test('a ralph pass counts once: stop-hook feedback then meta re-invocation', () => {
  const lines = [
    raw({ type: 'user', isMeta: true, message: { content: 'Stop hook feedback:\n\n/roles:sm next unattended' } }), asst(50),
    raw({ type: 'user', isMeta: true, message: { content: '(Re-invocation of /roles:sm next unattended)' } }), asst(60),
    user('<command-message>roles:sm</command-message>\n<command-name>/roles:sm</command-name>\n<command-args>next</command-args>'), asst(70),
  ];
  assert.deepStrictEqual(itemStarts(lines.join('\n')), [50, 70]);
});

test('real transcript format: typed /roles:sm and ralph-loop command with /roles:sm args', () => {
  const lines = [
    user('<command-message>ralph-loop:ralph-loop</command-message>\n<command-name>/ralph-loop:ralph-loop</command-name>\n<command-args>"/roles:sm next unattended" --max-iterations 5</command-args>'), asst(11),
    user('<command-message>ralph-loop:ralph-loop</command-message>\n<command-name>/ralph-loop:ralph-loop</command-name>\n<command-args>"fix typos"</command-args>'), asst(99),
    userBlocks('<command-message>roles:sm</command-message>\n<command-name>/roles:sm</command-name>\n<command-args>#21</command-args>'), asst(22),
  ];
  assert.deepStrictEqual(itemStarts(lines.join('\n')), [11, 22]);
});
