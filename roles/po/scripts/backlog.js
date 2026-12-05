#!/usr/bin/env node
// Usage: node backlog.js <BACKLOG.md>
// Prints the open checklist items (- [ ] / * [ ]) as JSON [{title, body}]. Indented lines under an item
// are its body. Checked items (and their indented lines) are skipped.
const fs = require('node:fs');

function parseBacklog(text) {
  const items = [];
  let cur = null;
  for (const line of text.replace(/\r\n/g, '\n').split('\n')) {
    const m = line.match(/^[-*] \[( |x|X)\]\s*(.*)$/);
    if (m) {
      cur = m[1] === ' ' ? { title: m[2].trim(), body: [] } : null;
      if (cur) items.push(cur);
    } else if (cur && /^\s+\S/.test(line)) {
      cur.body.push(line);
    } else if (cur && line.trim() === '') {
      cur.body.push('');
    } else {
      cur = null;
    }
  }
  return items.map((it) => {
    const lines = it.body;
    const indent = Math.min(...lines.filter((l) => l.trim()).map((l) => l.match(/^\s*/)[0].length), Infinity);
    const body = lines.map((l) => (Number.isFinite(indent) ? l.slice(indent) : l)).join('\n').trim();
    return { title: it.title, body };
  });
}

module.exports = { parseBacklog };

if (require.main === module) {
  const file = process.argv[2];
  if (!file) { console.error('usage: backlog.js <BACKLOG.md>'); process.exit(2); }
  console.log(JSON.stringify(parseBacklog(fs.readFileSync(file, 'utf8')), null, 2));
}
