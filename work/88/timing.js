// 500 KB timing check for the #88 push rules: each shape must answer in < 2 s. Usage: node work/88/timing.js
const { spawnSync } = require('child_process');
const shapes = {
  pushDollar: ['Bash', 'git push ' + '$( '.repeat(170000)],
  pushPlain: ['Bash', 'git push origin x; ' + 'tail -f log '.repeat(40000)],
  manyPush: ['Bash', 'git push a '.repeat(45000) + '--force'],
  manyPushParen: ['Bash', 'git push (a '.repeat(40000) + '--force'],
  psBraces: ['PowerShell', 'git push { '.repeat(45000) + ' --force'],
  psAt: ['PowerShell', 'git push @{ '.repeat(40000)],
  quoted: ['Bash', 'git push "$(echo "a;b")" '.repeat(18000) + '--force'],
  backtick: ['Bash', 'git push `a; b` '.repeat(30000) + '--force'],
  lines: ['Bash', 'git push x ( \n'.repeat(35000) + 'git push --force'],
};
for (const [k, [tool, command]] of Object.entries(shapes)) {
  const t0 = Date.now();
  const r = spawnSync(process.execPath, ['hooks/guard.js'], { input: JSON.stringify({ tool_name: tool, tool_input: { command } }), encoding: 'utf8', timeout: 30000, maxBuffer: 1 << 26 });
  let d = 'none';
  try { d = JSON.parse(r.stdout).hookSpecificOutput.permissionDecision; } catch { /* no decision */ }
  console.log(k, command.length, `${Date.now() - t0} ms`, d);
}
