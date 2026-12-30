#!/usr/bin/env node
// Usage: node labels.js <owner/repo>
// Creates the standard labels that are missing; never touches existing ones. gh api (REST) only.
const { execFileSync } = require('node:child_process');

const STANDARD = [
  { name: 'story', color: '0e8a16', description: 'New behavior' },
  { name: 'bug', color: 'd73a4a', description: 'Broken behavior' },
  { name: 'chore', color: 'c5def5', description: 'Maintenance, no new behavior' },
  { name: 'sev:1', color: 'b60205', description: 'Severity 1: highest' },
  { name: 'sev:2', color: 'e99695', description: 'Severity 2' },
  { name: 'sev:3', color: 'f9d0c4', description: 'Severity 3: lowest' },
  { name: 'prio:1', color: '5319e7', description: 'Priority 1: first' },
  { name: 'prio:2', color: 'a28bd9', description: 'Priority 2' },
  { name: 'prio:3', color: 'd4c5f9', description: 'Priority 3: last' },
  { name: 'ready', color: '0075ca', description: 'Ready to be picked up' },
  { name: 'in-progress', color: 'fbca04', description: 'A role is working on it' },
  { name: 'blocked', color: '000000', description: 'Cannot proceed' },
  { name: 'needs-you', color: 'ff7619', description: 'Waiting for the user' },
  { name: 'approved', color: '0e8a16', description: 'Set by the user only: go with the recommendations' },
  { name: 'needs-triage', color: 'ededed', description: 'Not evaluated yet' },
  { name: 'needs-info', color: 'd876e3', description: 'Waiting on the author for more information' },
  { name: 'ready-for-agent', color: '0e8a16', description: 'An agent takes the next step' },
  { name: 'ready-for-human', color: 'ff7619', description: 'PR: ready for you to read and merge' },
  { name: 'wontfix', color: 'ffffff', description: 'Will not be worked on' },
  { name: 'from-kitchen', color: 'fef2c0', description: 'Filed by the kitchen; waits for your ready label' },
  { name: 'kitchen-review', color: 'fbca04', description: 'Improves how the kitchen works; you merge it' },
  { name: 'epic', color: 'ededed', description: 'Tracker, not a work item' },
  { name: 'human-step', color: 'bfd4f2', description: 'Has a step only the user can do; unattended runs skip it' },
];

function missingLabels(existing) {
  const have = new Set(existing.map((n) => n.toLowerCase()));
  return STANDARD.filter((l) => !have.has(l.name.toLowerCase()));
}

const defaultGh = (args) => execFileSync('gh', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });

function run(argv, gh = defaultGh) {
  const repo = argv[0];
  if (!repo) throw new Error('usage: labels.js <owner/repo>');
  const existing = JSON.parse(gh(['api', '--paginate', '--slurp', `repos/${repo}/labels?per_page=100`])).flat().map((l) => l.name);
  const missing = missingLabels(existing);
  for (const l of missing) {
    gh(['api', '-X', 'POST', `repos/${repo}/labels`, '-f', `name=${l.name}`, '-f', `color=${l.color}`, '-f', `description=${l.description}`]);
  }
  return `${missing.length} created${missing.length ? ': ' + missing.map((l) => l.name).join(', ') : ''}`;
}

module.exports = { STANDARD, missingLabels, run };

if (require.main === module) {
  try {
    console.log(run(process.argv.slice(2)));
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
}
