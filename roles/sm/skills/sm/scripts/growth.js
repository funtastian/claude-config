// Measures main-session growth per item from a session transcript (.jsonl).
// Usage: node growth.js <transcript.jsonl>
// Prints input tokens (input + cache read + cache creation) at each `/roles:sm` item start,
// the growth per item and a verdict against the 25k-per-item threshold.
const fs = require('node:fs');

const THRESHOLD = 25000;

function promptText(entry) {
  const c = entry.message && entry.message.content;
  if (typeof c === 'string') return c;
  if (Array.isArray(c)) return c.map((b) => (b && b.text) || '').join('\n');
  return '';
}

// A genuine item start: a real user prompt (typed command or ralph-loop stop-hook feedback).
// Ralph-loop re-feeds are stored as isMeta entries "Stop hook feedback:\n\n<prompt>" and count as starts.
// Other isMeta notes, compaction summaries and task-notifications also mention /roles:sm but are not starts.
function isItemStart(e) {
  if (e.type !== 'user' || e.isCompactSummary) return false;
  const t = promptText(e).trimStart();
  if (e.isMeta) return t.startsWith('Stop hook feedback:') && t.includes('/roles:sm');
  if (t.startsWith('<task-notification>')) return false;
  // Real typed command: "<command-message>roles:sm</command-message>\n<command-name>/roles:sm</command-name>\n<command-args>..."
  if (t.includes('<command-name>/roles:sm</command-name>')) return true;
  const ralph = t.match(/<command-name>\/ralph-loop:ralph-loop<\/command-name>([\s\S]*)/);
  if (ralph && ralph[1].includes('/roles:sm')) return true;
  return /^\/roles:sm/.test(t) || (t.startsWith('Stop hook feedback:') && t.includes('/roles:sm'));
}

function itemStarts(jsonl) {
  const starts = [];
  let waiting = false;
  for (const line of jsonl.split('\n')) {
    let e;
    try { e = JSON.parse(line); } catch { continue; }
    if (isItemStart(e)) waiting = true;
    else if (e.type === 'assistant' && waiting && e.message && e.message.usage) {
      const u = e.message.usage;
      starts.push((u.input_tokens || 0) + (u.cache_read_input_tokens || 0) + (u.cache_creation_input_tokens || 0));
      waiting = false;
    }
  }
  return starts;
}

function formatGrowth(starts) {
  if (!starts.length) return 'no /roles:sm item starts found';
  const lines = starts.map((t, i) => `item ${i + 1}: ${t}${i ? ` (+${t - starts[i - 1]})` : ''}`);
  if (starts.length < 2) return [...lines, 'need at least 2 items for a growth verdict'].join('\n');
  const avg = Math.round((starts[starts.length - 1] - starts[0]) / (starts.length - 1));
  const notable = avg > THRESHOLD;
  lines.push(`average growth: ${avg} per item`, `verdict: ${notable ? 'notable' : 'not notable'} (threshold ${THRESHOLD})`);
  return lines.join('\n');
}

module.exports = { itemStarts, formatGrowth };

if (require.main === module) {
  const file = process.argv[2];
  if (!file) { console.error('usage: node growth.js <transcript.jsonl>'); process.exit(2); }
  console.log(formatGrowth(itemStarts(fs.readFileSync(file, 'utf8'))));
}
