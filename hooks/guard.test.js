const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const { spawnSync } = require('child_process');

const GUARD = process.env.GUARD_SCRIPT || path.join(__dirname, 'guard.js');
const send = (input) => spawnSync(process.execPath, [GUARD], { input, encoding: 'utf8' });
const run = (command, toolName = 'Bash') => send(JSON.stringify({ tool_name: toolName, tool_input: { command } }));
const decisionOf = (r) => {
  if (r.status === 0 && r.stdout === '') return 'allow';
  return JSON.parse(r.stdout).hookSpecificOutput.permissionDecision;
};
const table = (expected, commands, toolName = 'Bash') => {
  for (const c of commands) test(`${toolName} ${expected}: ${JSON.stringify(c).slice(0, 90)}`, () => assert.strictEqual(decisionOf(run(c, toolName)), expected));
};
const NL = '\n';

// ---- AC1: mentions are allowed, the bare delete is denied
table('allow', [
  `cat > notes.md <<'EOF'${NL}never run rm -rf / on a server${NL}EOF`,
  'echo "never run rm -rf / on a server"',
  'grep -n "rm -rf /" notes.md',
]);
table('deny', ['rm -rf /']);

// ---- AC2: real dangerous commands keep deny
table('deny', [
  'rm -rf /', 'rm -rf "/"', "rm -rf '~'", 'rm -rf "$HOME"', 'rm -rf .', 'rd /s /q C:\\', 'format C:', 'diskpart',
  'mkfs.ext4 /dev/sda1', 'dd if=/dev/zero of=/dev/sda', ':(){ :|:& };:',
  'ls; rm -rf /', 'ls && rm -rf /', 'false || rm -rf /', 'ls | rm -rf /', `ls${NL}rm -rf /`,
  'if true; then rm -rf /; fi', '{ rm -rf /; }',
  'sudo rm -rf /', 'doas rm -rf /', 'timeout 5 rm -rf /', 'nice -n 10 rm -rf /', 'nohup rm -rf / &', 'env rm -rf /',
  '/usr/bin/env rm -rf /', 'command rm -rf /', 'exec rm -rf /', 'time rm -rf /', 'VAR=1 rm -rf /', '/bin/rm -rf /',
  '\\rm -rf /', 'busybox rm -rf /', 'wsl rm -rf /', 'echo x | xargs rm -rf /', 'find . -exec rm -rf / \\;', 'cmd /c rd /s /q C:\\',
]);
table('deny', [
  'Remove-Item -Recurse -Force C:\\', 'Remove-Item -Recurse -Force "C:\\"', 'Format-Volume -DriveLetter D', 'Clear-Disk -Number 1',
  'Initialize-Disk 1', '$v = Format-Volume -DriveLetter D', 'Invoke-Command { Clear-Disk -Number 1 }',
  '& { Remove-Item -Recurse -Force C:\\ }', 'Get-Date; Clear-Disk -Number 1',
], 'PowerShell');

// ---- AC3: text that is or may be executed keeps deny
table('deny', [
  'sh -c "rm -rf /"', "bash -c 'rm -rf /'", 'zsh -c "rm -rf /"', 'su -c "rm -rf /" root', 'eval "rm -rf /"', 'ssh host "rm -rf /"',
  'timeout 5 bash -c "rm -rf /"', 'nice sh -c "rm -rf /"', 'wsl bash -c "rm -rf /"', "doas sh -c 'rm -rf /'", 'sudo bash -c "rm -rf /"',
  '/usr/bin/env bash -c "rm -rf /"', 'find . -exec sh -c "rm -rf /" \\;', 'echo x | xargs sh -c "rm -rf /"',
  'mytool "rm -rf /"',
  'echo "rm -rf /" | sh', "printf 'rm -rf /' | bash", `bash <<'EOF'${NL}rm -rf /${NL}EOF`, `cat <<'EOF' | sh${NL}rm -rf /${NL}EOF`,
  'echo "$(rm -rf / 2>&1)"', 'echo "`rm -rf / 2>&1`"', `cat <<EOF${NL}$(rm -rf / 2>&1)${NL}EOF`,
  'gh issue create --title x --body "$(rm -rf / 2>&1)"',
]);
table('deny', [
  'pwsh -c "Remove-Item -Recurse -Force C:\\"', 'powershell -Command "Format-Volume -DriveLetter D"', 'iex "Clear-Disk -Number 1"',
  "Invoke-Expression 'Remove-Item -Recurse -Force C:\\'", 'Write-Output "$(Format-Volume -DriveLetter D)"',
  `Write-Output @"${NL}$(Clear-Disk -Number 1)${NL}"@`,
], 'PowerShell');

// ---- AC6 (baseline part): quoting that could hide a command, malformed input
table('deny', [
  'echo "a" ; rm -rf /', `echo "it's" && rm -rf /`, `echo 'say "hi"' && rm -rf /`, 'echo "say \\"hi\\"" && rm -rf /', 'echo "a\\\\" && rm -rf /',
  `cat <<'EOF'${NL}notes${NL}EOF${NL}rm -rf /`, `cat <<'EOF' && rm -rf /${NL}notes${NL}EOF`,
  'echo "abc && rm -rf /', `cat <<'EOF'${NL}rm -rf /`,
]);
table('deny', [
  'echo "C:\\" ; rm -rf /', 'echo "a`"b" ; Remove-Item -Recurse -Force C:\\', "echo 'it''s' ; Remove-Item -Recurse -Force C:\\",
], 'PowerShell');

// ---- AC5: ask rules, and deny beats ask
table('ask', [
  'git push --force', 'git push -f origin feature', 'git push origin main', 'git push origin master', 'git reset --hard', 'git clean -fd',
  'git branch -D old', 'git checkout .', 'git restore .', 'git checkout -- .', 'npm test && git push --force', 'timeout 60 git push --force',
  'sh -c "git reset --hard"', 'git commit -m "x" && git push origin main',
]);
table('deny', ['git push --force && rm -rf /']);

// ---- AC7: allowed today stays allowed; silent contract
table('allow', [
  'rm -rf ./build', 'rm -rf node_modules', 'git push --force-with-lease', 'git push origin feature', 'git branch -d old', 'git checkout main',
  'cat diskpart.txt', 'echo see format C: for details', 'ls -la',
]);
table('allow', ['Get-Help diskpart'], 'PowerShell');
test('empty command gives no stdout and exit 0', () => { const r = run(''); assert.strictEqual(r.stdout, ''); assert.strictEqual(r.status, 0); });
test('invalid JSON gives no stdout and exit 0', () => { const r = send('{not json'); assert.strictEqual(r.stdout, ''); assert.strictEqual(r.status, 0); });
test('missing tool_input.command gives no stdout and exit 0', () => { const r = send('{"tool_name":"Bash","tool_input":{}}'); assert.strictEqual(r.stdout, ''); assert.strictEqual(r.status, 0); });

// ---- exact reason texts and the doctor.sh shape
test('deny reason text for rm -rf / is unchanged', () => {
  assert.strictEqual(JSON.parse(run('rm -rf /').stdout).hookSpecificOutput.permissionDecisionReason,
    'Blocked by guard hook: Recursive force delete of a root, home or wildcard path. If you really mean it, run it yourself.');
});
test('doctor.sh shape (no tool_name) asks with the force-push reason', () => {
  const r = send('{"tool_input":{"command":"git push --force"}}');
  const o = JSON.parse(r.stdout).hookSpecificOutput;
  assert.strictEqual(o.permissionDecision, 'ask');
  assert.strictEqual(o.permissionDecisionReason, 'Guard hook: Force push rewrites remote history (use --force-with-lease if you must).');
});

// ---- AC4 (Bash, quoted arguments of text commands)
table('allow', [
  'gh issue create --title x --body "never run rm -rf / on a server"',
  'git commit -m "never git push --force to main"',
  "printf '%s\\n' \"rm -rf /\"",
  "echo ':(){ :|:& };:'",
  'echo "git reset --hard"',
  "echo '$(rm -rf / 2>&1)'",
  'echo "rm -rf /" | grep rm',
  'rg "Format-Volume" notes.md',
]);

// ---- fail closed: not a text-only call, or unsure syntax, keeps today's decision
table('deny', [
  'echo "rm -rf /"; ls',
  'X=1 echo "rm -rf / "',
  "printf -v x 'rm -rf / '",
  'rg --pre sh "rm -rf / "',
  '"echo" "rm -rf / "',
  `echo x # '${NL}rm -rf /${NL}echo '`,
  "echo $'a\\'' ; rm -rf / ; echo 'b''",
  'echo "${x:-rm -rf / }"',
  'echo \\"rm -rf / \\"',
  'echo "x" > >(sh) "rm -rf / "',
  'git -c core.editor=x commit -m "rm -rf / "',
  'echo rm -rf /',
  'echo x # rm -rf /',
]);

// ---- Bash heredocs
table('allow', [
  `cat <<'EOF'${NL}$(rm -rf / 2>&1)${NL}EOF`,
  `cat <<EOF${NL}never run rm -rf / on a server${NL}EOF`,
  `cat <<-'EOF'${NL}\t\trm -rf /${NL}\tEOF`,
  `cat <<'A' <<'B'${NL}rm -rf /${NL}A${NL}git reset --hard${NL}B`,
  `cat <<<"rm -rf /"`,
  'echo "x" 2>&1 | grep x',
]);
table('deny', [
  `cat <<'EOF'${NL}rm -rf / ${NL} EOF`,
  `cat <<'EOF' > x.sh${NL}rm -rf / ${NL}EOF${NL}sh x.sh`,
  `cat <<EOF${NL}$(rm -rf / 2>&1)${NL}EOF`,
  `cat <<EOF${NL}\`rm -rf / 2>&1\`${NL}EOF`,
  `cat <<EOF${NL}EO\\${NL}F${NL}rm -rf /${NL}EOF`,
  `cat <<EOF${NL}\${x:-rm -rf / }${NL}EOF`,
  `cat <<'EOF'${NL}x${NL}EOF${NL}rm -rf /${NL}cat <<'EOF'${NL}y${NL}EOF`,
  `cat <<'EOF' "a${NL}EOF${NL}rm -rf /${NL}"`,
]);

// ---- Bash $( ... ) recursion
table('allow', [
  `gh issue create --title x --body "$(cat <<'EOF'${NL}never run rm -rf / on a server${NL}EOF${NL})"`,
  `git commit -m "$(cat <<'EOF'${NL}avoid git reset --hard${NL}EOF${NL})"`,
  'echo "$(echo "hello")"',
  'echo "$(echo "rm -rf / ")"',
  'echo "$(grep -n "rm -rf /" notes.md)"',
]);
table('deny', [
  '$(echo "rm -rf / ")',
  'echo "$(echo "rm -rf / ")" | sh',
  `echo "$(cat <<'EOF'${NL}x${NL}EOF${NL})"; rm -rf /`,
  'echo "$(echo rm -rf / )"',
  'echo "$(echo "x" ; rm -rf / )"',
  'echo "$(echo x) "$(rm -rf / )',
  `cat <<'EOF' "$(echo x${NL}EOF${NL}rm -rf / )"`,
  'echo "$((1+2))" ; rm -rf /',
  'echo "$(echo "unterminated )" ; rm -rf /',
  'echo "$(echo \\\'x)" ; rm -rf /',
  'echo "$(' .repeat(25) + 'x' + ')"'.repeat(25) + ' ; rm -rf /',
]);

// ---- PowerShell quoting
table('allow', [
  "Write-Output 'Remove-Item -Recurse -Force C:\\'",
  'Write-Host "Clear-Disk is dangerous"',
  'Select-String -Pattern "Format-Volume" notes.md',
  "Write-Output '$(Format-Volume -DriveLetter D)'",
  'WRITE-OUTPUT "Clear-Disk -Number 1"',
  "Write-Output 'it''s Clear-Disk -Number 1'",
  'Write-Output "say ""Clear-Disk -Number 1"" now"',
  'Write-Output "a`" Clear-Disk -Number 1" 2>&1',
], 'PowerShell');
table('deny', [
  "Write-Output 'abc\u2019 ; Clear-Disk -Number 1 ; Write-Output 'x\u2019 'y'",
  '$x = Write-Output "Clear-Disk -Number 1"; iex $x',
  "Write-Output a'b ; Clear-Disk -Number 1 ; Write-Output 'c",
  "Write-Output x <# ' #> ; Clear-Disk -Number 1 ; Write-Output '",
  'Write-Output "x" & Clear-Disk -Number 1 "y"',
  'Write-Output "x" # \'\nClear-Disk -Number 1\nWrite-Output \'y',
  'Write-Output "x"; Clear-Disk -Number 1',
  'Write-Output "$(Clear-Disk -Number 1)"',
  'Write-Output "${env:x}" ; Clear-Disk -Number 1',
  'Write-Output (Clear-Disk -Number 1) "x"',
  'Write-Output @(Clear-Disk -Number 1) "x"',
  'Write-Output "x" "unterminated ; Clear-Disk -Number 1',
  'Write-Output "x"--% ; Clear-Disk -Number 1',
  'Write-Output "a" | iex "Clear-Disk -Number 1"',
], 'PowerShell');

// ---- PowerShell here-strings
table('allow', [
  `Write-Output @'${NL}Clear-Disk -Number 1${NL}'@`,
  `Write-Output @"${NL}Clear-Disk -Number 1${NL}"@`,
  `Write-Output @'${NL}it's ' @ '' Clear-Disk${NL}'@`,
], 'PowerShell');
table('deny', [
  `Write-Output @'${NL}x${NL}'@${NL}Clear-Disk -Number 1`,
  `Write-Output @"${NL}$(Clear-Disk -Number 1)${NL}"@`,
  `Write-Output @'${NL}Clear-Disk -Number 1${NL}x'@`,
  `Write-Output @'${NL}Clear-Disk -Number 1${NL}'@ ; Clear-Disk -Number 1`,
  `Write-Output @'Clear-Disk -Number 1${NL}'@`,
  `Write-Output @"${NL}\${env:x} Clear-Disk -Number 1${NL}"@`,
  `Write-Output @'${NL}Clear-Disk -Number 1`,
], 'PowerShell');

// ---- AC8: large inputs are decided within 2 seconds
const timed = (name, command, expected) => test(`500 KB input ${name} is ${expected} within 2 s`, () => {
  const t0 = Date.now();
  const r = run(command);
  const ms = Date.now() - t0;
  assert.strictEqual(decisionOf(r), expected);
  assert.ok(ms < 2000, `took ${ms} ms`);
});
const KB500 = 500 * 1024;
timed('(a) long quoted string then delete', 'echo "' + 'a'.repeat(KB500) + '" ; rm -rf /', 'deny');
timed('(b) many unquoted words', 'a b '.repeat(KB500 / 4), 'allow');
timed('(c) alternating quotes then delete', '"\''.repeat(KB500 / 2) + ' ; rm -rf /', 'deny');


// ---- #19: git global options in front of the subcommand must not hide it
const reasonOf = (r) => JSON.parse(r.stdout).hookSpecificOutput.permissionDecisionReason;
const sameAsk = (withOptions, without, toolName = 'Bash') => test(`${toolName} ask, same reason as plain form: ${withOptions}`, () => {
  const a = run(withOptions, toolName);
  const b = run(without, toolName);
  assert.strictEqual(decisionOf(a), 'ask');
  assert.strictEqual(decisionOf(b), 'ask');
  assert.strictEqual(reasonOf(a), reasonOf(b));
});
sameAsk('git -C ../repo push --force origin feature', 'git push --force origin feature');
sameAsk('git -C ../repo push -f origin feature', 'git push -f origin feature');
sameAsk('git -C ../repo reset --hard', 'git reset --hard');
sameAsk('git -C ../repo reset --hard HEAD~1', 'git reset --hard');
table('ask', ['git -C status reset --hard', 'git status && git -C ../repo reset --hard']);
sameAsk('git -c core.editor=vim push --force origin feature', 'git push --force origin feature');
sameAsk('git -c user.name=x reset --hard', 'git reset --hard');
table('ask', [
  'git --git-dir=../repo/.git push -f origin feature', 'git --git-dir ../repo/.git push -f origin feature', 'git --git-dir=../repo/.git reset --hard',
  'git --work-tree=../repo reset --hard', 'git --work-tree ../repo reset --hard', 'git --work-tree=../repo push --force origin feature',
  'git --no-pager push --force origin feature', 'git --no-pager reset --hard',
  'git --no-pager -C "../my repo" -c core.pager=less --git-dir=.git --work-tree=. push -f origin feature',
]);
sameAsk('git -C ../repo push origin main', 'git push origin main');
sameAsk('git -C ../repo clean -fd', 'git clean -fd');
sameAsk('git -C ../repo branch -D old', 'git branch -D old');
sameAsk('git -C ../repo checkout .', 'git checkout .');
test('force-with-lease gets the same no-prompt decision with and without global options', () => {
  assert.strictEqual(decisionOf(run('git push --force-with-lease origin feature')), 'allow');
  assert.strictEqual(decisionOf(run('git -C ../repo -c core.pager=less push --force-with-lease origin feature')), 'allow');
});
table('allow', [
  'git -C ../repo status', 'git -c core.pager=less log', 'git --no-pager -C ../repo reset --soft HEAD~1', 'git --git-dir=.git push origin feature',
]);

// ---- #19 (tester): other global options and restore also ask
table('ask', ['git -C ../repo restore .', 'git -p reset --hard', 'git --bare reset --hard', 'git --exec-path=/x push --force origin feature', 'git --paginate push -f origin feature']);

// ---- #19 round 2: backslash, backtick and $( ) in option values must not hide the subcommand
table('ask', [
  'git -C "C:\\repo\\" reset --hard', 'git -C "C:\\repo\\" push --force origin feature', 'git -C C:\\repo\\ push --force origin feature', 'git -C .\\repo\\ reset --hard',
], 'PowerShell');
table('ask', [
  'git -C $(git rev-parse --show-toplevel) push --force origin feature', 'git -C $(dirname "$f") reset --hard', 'git -C `pwd` push --force origin feature',
]);
timed('(d) many backslash-ended options then plain text', 'git -C a\\ '.repeat(KB500 / 20) + 'x', 'ask');

// ---- #19 round 3: hitting a cap in the git option scan fails closed (ask), never passes
const opts13 = 'git' + ' --no-pager'.repeat(13);
table('ask', [
  opts13 + ' push --force origin feature', opts13 + ' reset --hard', opts13 + ' branch -D old', opts13 + ' push origin main',
  'git' + ' -C a'.repeat(13) + ' reset --hard', 'git' + ' -c k=v'.repeat(13) + ' reset --hard', 'git' + ' -C .'.repeat(20) + ' reset --hard',
  'git -C ' + '"a"b'.repeat(33) + ' reset --hard', 'git --git-dir=' + '"a"b'.repeat(33) + ' push --force origin feature', 'git -C ' + 'a\\ '.repeat(70) + 'x reset --hard',
]);
table('ask', ['git' + ' -C .'.repeat(13) + ' reset --hard'], 'PowerShell');
table('allow', [
  'git' + ' --no-pager'.repeat(12) + ' log', 'git' + ' -C a'.repeat(5) + ' status', 'git -C ' + '"a"b'.repeat(20) + ' log',
]);

// ---- #19 round 4: git option scan is one linear pass; hostile option values answer fast (each < 2 s)
const timedRun = (name, command, expected, toolName = 'Bash', reason) => test(`git scan timing ${toolName} ${name} is ${expected} within 2 s`, () => {
  const t0 = Date.now();
  const r = spawnSync(process.execPath, [GUARD], { input: JSON.stringify({ tool_name: toolName, tool_input: { command } }), encoding: 'utf8', timeout: 20000 });
  const ms = Date.now() - t0;
  assert.ok(ms < 2000, `took ${ms} ms`);
  assert.strictEqual(decisionOf(r), expected);
  if (reason) assert.ok(reasonOf(r).includes(reason), reasonOf(r));
});
for (const n of [40, 400, 4000]) {
  const hard = ' reset --hard';
  timedRun(`-C + ${n} backticks`, 'git -C ' + '`'.repeat(n) + hard, 'ask');
  timedRun(`-C + ${n} backslashes`, 'git -C ' + '\\'.repeat(n) + hard, 'ask');
  timedRun(`-C + ${n} double quotes`, 'git -C ' + '"'.repeat(n) + hard, 'ask');
  timedRun(`-C + ${n} "$("`, 'git -C ' + '$('.repeat(n) + hard, 'ask');
  timedRun(`-C + ${n} mixed`, 'git -C ' + '`\\"$('.repeat(n / 4) + hard, 'ask');
}
timedRun('140 KB of "git -a "', 'git -a '.repeat(20000), 'ask');
timedRun('five lines of a`\ words then reset --hard', ('git -C ' + 'a`\\'.repeat(30) + ' status\n').repeat(5) + 'git reset --hard', 'ask');
timedRun('500 KB of backticks then reset --hard', 'git -C ' + '`'.repeat(KB500 / 2) + ' reset --hard', 'ask');

// ---- PowerShell ( ... ) grouping is one opaque word
table('ask', [
  'git -C (git rev-parse --show-toplevel) push --force origin feature',
  'git -C (Join-Path $HOME repo) reset --hard',
  'git -C ((Get-Location).Path) reset --hard',
  'git -C (Join-Path $HOME repo reset --hard',
], 'PowerShell');
table('allow', ['git -C (Get-Location) status', 'git -C ((Get-Location).Path) status'], 'PowerShell');

// ---- nested groups inside $( ) and a "(" in the middle of a PowerShell word
table('ask', [
  'git -C $(Join-Path (Get-Location) repo) reset --hard',
  'git -C a(b c) reset --hard',
], 'PowerShell');
table('ask', ['git -C $(cd $(dirname $0) && pwd) reset --hard']);
table('allow', ['git -C $(Join-Path (Get-Location) repo) status'], 'PowerShell');

// ---- #20 task 1: subshell, quoted and prefixed recursive force rm of a root (AC1, AC2, AC4, AC6)
table('deny', [
  '(rm -rf /)', 'rm --no-preserve-root -rf /', '"rm" -rf /', "'rm' -rf /",
  '$(rm -rf /)', '`rm -rf /`', '(rm -rf /*)', '(rm -rf ~)', '(rm -rf $HOME)', 'echo ok && (rm -rf /)', 'bash -c "(rm -rf /)"',
  '"rm" -fr ~', "'rm' -r -f $HOME", '"/bin/rm" -rf /', '("rm" -rf /)',
  'sudo rm --no-preserve-root -rf /', 'env rm -r --no-preserve-root -f /', 'command "rm" -rf /', 'sudo "rm" -rf ~', '(sudo rm -rf /)',
]);

// ---- #20 task 2: today's decisions stay (AC7, AC8, AC9)
table('deny', [
  'rm -rf /', 'rm -fr ~', 'rm -r -f $HOME', 'rm --recursive --force /*', 'sudo rm -rf /', 'rd /s /q C:\\', 'format C:',
  'mkfs.ext4 /dev/sda', 'dd if=/dev/zero of=/dev/sda', ':(){ :|:& };:',
]);
table('deny', ['Remove-Item -Recurse -Force C:\\'], 'PowerShell');
table('ask', ['git push --force', 'git push origin main', 'git reset --hard', 'git clean -fd', 'git branch -D old', 'git checkout .']);
table('allow', [
  'rm -rf ./build', 'rm -rf /tmp/build', '(rm -rf build)', '"rm" -rf node_modules', 'rm --no-preserve-root -rf /tmp/x', 'rd /s /q C:\\temp',
  'ls /', 'echo hello',
]);
table('allow', ['Start-Process cmd -ArgumentList "/c rd /s /q C:\\temp\\build"', 'Remove-Item -Recurse -Force .\\dist'], 'PowerShell');

// ---- #20 task 3: long rm options (AC3, AC4)
table('deny', [
  'rm --no-preserve-root -fr /', 'rm --no-preserve-root -r -f /', 'rm --no-preserve-root --recursive --force /', 'rm -r --no-preserve-root -f /',
  'rm -v -rf /', 'rm --recursive -f /', 'rm -r --force ~', 'rm -R -f $HOME', 'rm --force --recursive /*', '"rm" --recursive --force /*',
]);

// ---- #20 task 4: cmd rd / rmdir from Start-Process, cmd /c in quotes, either switch order (AC1, AC5)
for (const tool of ['PowerShell', 'Bash']) {
  table('deny', [
    'Start-Process cmd -ArgumentList "/c rd /s /q C:\\"',
    "Start-Process cmd -ArgumentList '/c rd /s /q C:\\'",
    'Start-Process cmd.exe -ArgumentList "/c rmdir /s /q C:\\"',
    'Start-Process -FilePath cmd -ArgumentList "/c","rd","/s","/q","C:\\"',
    'Start-Process cmd -ArgumentList "/c rd /s /q D:"',
    'cmd /c "rd /s /q C:\\"',
    'rd /q /s C:\\',
    'rd /s /q "C:\\"',
  ], tool);
}

// ---- #20 task 5: Remove-Item inside a group or substitution (AC2)
table('deny', ['(Remove-Item -Recurse -Force C:\\)', '$(Remove-Item -Recurse -Force ~)'], 'PowerShell');

// ---- #20 task 6: in clean text a run closes at a separator; in unclean text it reaches the end (fails closed)
table('allow', ['rm -f out.txt && grep -rn TODO .', 'rm -f a.log; cp -rf src/x .']);
table('ask', ['git rm -r --cached . && git add . && git commit -m "untrack" && git push -f']);
table('deny', [
  '"rm" -rf "a;b" /', '"rm" -rf a\\;b /', '"rm" -rf $(cd x; pwd) /', '"rm" -rf x \\' + NL + '/',
  `cat <<EOF${NL}'${NL}EOF${NL}"rm" -rf ' ; ' /`, `echo x # '${NL}"rm" -rf ' ; ' /`,
  '"rm" -rf >|log ~', 'rm -r --force >| log /', '"rm" -rf $[1|1] ~',
]);
table('deny', ['Remove-Item -Force x,' + NL + 'C:\\ -Recurse', '"rm" -rf \u2018a;b\u2019 /'], 'PowerShell');

// ---- #20 task 7: the delete scan is linear (each < 2 s on ~500 KB)
const scanTimed = (name, command, expected, toolName = 'Bash') => test(`delete scan timing ${name} is ${expected} within 2 s`, () => {
  const t0 = Date.now();
  const r = spawnSync(process.execPath, [GUARD], { input: JSON.stringify({ tool_name: toolName, tool_input: { command } }), encoding: 'utf8', timeout: 10000 });
  const ms = Date.now() - t0;
  assert.ok(ms < 2000, `took ${ms} ms`);
  assert.strictEqual(decisionOf(r), expected);
});
scanTimed('many quoted rm words', '"rm" x '.repeat(KB500 / 7), 'allow');
scanTimed('many closed runs then a root delete', '"rm" -f x; '.repeat(KB500 / 11) + '"rm" -rf /', 'deny');
scanTimed('500 KB of "(" then a root delete', '('.repeat(KB500) + '"rm" -rf /', 'deny');
scanTimed('separators inside one quote', '"rm" -rf "' + ';'.repeat(KB500) + '" /', 'deny');
scanTimed('one huge option word', '"rm" -' + 'r'.repeat(KB500) + ' x', 'allow');
scanTimed('one huge word after the flags', '"rm" -rf ' + 'a'.repeat(KB500), 'allow');
scanTimed('500 KB of backslashes then a root delete', '\\'.repeat(KB500) + ' "rm" -rf /', 'deny');
scanTimed('Start-Process with 100000 array items', 'Start-Process cmd -ArgumentList ' + '"/q",'.repeat(KB500 / 5) + '"/c rd /s /q C:\\"', 'deny', 'PowerShell');
scanTimed('Remove-Item -Force and many separators', 'Remove-Item -Force x' + ' ; y'.repeat(KB500 / 4), 'allow', 'PowerShell');

// ---- #70 task 1: Remove-Item rule is linear and stops at separators
const RI = 'Remove-Item -Recurse -Force x ';
scanTimed('Remove-Item repeated, harmless target (AC1)', RI.repeat(KB500 / RI.length), 'allow', 'PowerShell');
scanTimed('Remove-Item repeated, ending in a root (AC2)', RI.repeat(KB500 / RI.length) + 'Remove-Item -Recurse -Force C:\\', 'deny', 'PowerShell');
table('allow', [
  'Remove-Item -Recurse -Force x; Get-ChildItem C:\\',
  'Remove-Item -Recurse -Force x && Get-ChildItem C:\\',
  'Remove-Item -Recurse -Force x | Get-ChildItem C:\\',
], 'PowerShell');
table('deny', ['Remove-Item -Recurse -Force x; Remove-Item -Recurse -Force C:\\'], 'PowerShell');

// ---- #70 task 2: rm rule is linear and stops at separators
table('allow', ['rm -rf build 2>/dev/null; ls ~', 'rm -rf build && ls /', 'rm -rf build | ls ~']);
table('deny', ['rm -rf build; rm -rf /', 'rm -rf "a;b" /']);
const RM = 'rm -rf x ';
scanTimed('rm repeated, harmless target (AC2)', RM.repeat(KB500 / RM.length), 'allow');
scanTimed('rm repeated, ending in a root (AC2)', RM.repeat(KB500 / RM.length) + 'rm -rf /', 'deny');
// ---- #70 task 3: PowerShell redirect-all-streams is not a wildcard target
table('allow', [
  'Remove-Item -Recurse -Force .\\dist *>$null',
  'Remove-Item -Recurse -Force .\\dist *>> log.txt',
  'Remove-Item -Recurse -Force .\\dist *>&1',
], 'PowerShell');
table('deny', ['Remove-Item -Recurse -Force * *>$null', 'Remove-Item -Recurse -Force *'], 'PowerShell');
table('deny', ['rm -rf x *>/dev/null']);
// ---- #70 task 4: PowerShell rd / rmdir alias of Remove-Item
table('deny', [
  'rd -Recurse -Force C:\\', 'rmdir -Recurse -Force C:\\', 'rd -r -fo D:\\', 'rmdir -Recurse -Force ~',
], 'PowerShell');
table('deny', ['pwsh -c "rd -Recurse -Force C:\\"']);
table('allow', ['rd -Recurse -Force .\\build', 'rmdir .\\build'], 'PowerShell');
const RDP = 'rd -Recurse -Force x ';
scanTimed('PowerShell rd repeated, harmless target (AC2)', RDP.repeat(KB500 / RDP.length), 'allow', 'PowerShell');
scanTimed('PowerShell rd repeated, ending in a root (AC2)', RDP.repeat(KB500 / RDP.length) + 'rd -Recurse -Force C:\\', 'deny', 'PowerShell');
// ---- #70 task 5: cmd rd /s is judged by the scan only; a crossed run (after & or |) still denies a drive root
const RDC = 'rd /s /q x ';
scanTimed('cmd rd repeated, harmless target (AC2)', RDC.repeat(KB500 / RDC.length), 'allow');
scanTimed('cmd rd repeated, ending in a root (AC2)', RDC.repeat(KB500 / RDC.length) + 'rd /s /q C:\\', 'deny');
table('deny', ['rd /s /q x && dir D:', 'rd /s /q x && rd /s /q .']);
table('deny', ['rd /s /q x | dir C:\\'], 'PowerShell');
table('allow', ['rd /s /q build && cd ..']);

// ---- #70 round 2: findings F1-F3
// F1: `*>` is only the redirect operator outside quotes; in a quoted inner bash command `*` is a glob
table('deny', ["bash -c 'rm -rf *>/dev/null'", 'bash -c "rm -rf *>/dev/null"', "wsl sh -c 'rm -rf *>/dev/null'"], 'PowerShell');
// F2: a stored delete word (quoted, after `=`, argument to an alias command) keeps its run open across separators
table('deny', ["R='rm -rf'; $R /", 'R="rm -rf"; $R ~', 'alias x=rm; x -rf /']);
table('deny', ["$r = 'Remove-Item'; & $r -Recurse -Force C:\\", 'Set-Alias x Remove-Item; x -Recurse -Force C:\\'], 'PowerShell');
table('allow', ['sudo rm -rf build; ls /', 'command rm -f x && ls ~']);
// F3: a long cmd switch word is still /s
table('deny', ['rd /s/q/s/q/s/q/s/q/s C:\\'], 'Bash');
table('deny', ['cmd /c "rd /s/q/s/q/s/q/s/q/s C:\\"'], 'PowerShell');
// ---- #70 round 3: prefix words keep command position (git global options, exec-now wrappers); other `rm` words do not
// git prefix
table('deny', ['git rm -rf x; rm -rf /']);
table('allow', ['git rm -rf x; ls /']);
// S5 two-way: ask decisions on git rm keep holding with global options and wrappers
table('ask', [
  'git -C repo rm -r --cached . && git add . && git commit -m x && git push -f',
  'git -C repo rm -r --cached . && git push -f',
  'git -c core.x=y rm -r . || git push -f',
  'git --no-pager rm -r . && git push -f',
  'git --git-dir=r/.git rm -r . && git push -f',
  'time rm -r x; git add . && git commit -m x && git push -f',
  'nice rm -r x; git add . && git push -f',
  'nohup rm -r x; git add . && git push -f',
  'doas rm -r x; git add . && git push -f',
  'exec rm -r x; git add . && git push -f',
]);
table('allow', ['git -C repo rm -rf x; ls /', 'time rm -rf x; ls /']);
// Accepted S5 deviation (design.md): a non-bare `rm` word (docker rm, npm rm, quoted) fails closed
table('deny', ['docker rm -f web; cp -r conf .']);

// ==== #72 delete-scan gaps (own block: find, pipeline carry, ri/del/erase, dashes, ${HOME}, drive roots, dd) ====
// AC1, AC3: find -delete
table('deny', ['find / -delete', 'find ~ -delete', 'find $HOME -type d -delete', 'find /* -delete', 'find . -delete']);
table('allow', ['find build -delete', "find ./build -name '*.o' -delete", "find / -name '*.log' -print"]);
// AC2, AC3: find -exec rm and pipeline carry into xargs rm
table('deny', [
  'find / -exec rm -rf {} +', 'find ~ -exec rm -rf {} \\;', 'echo / | xargs rm -rf', 'find ~ -print0 | xargs -0 rm -rf',
  'ls -d /* | xargs rm -rf', 'echo / |& xargs rm -rf', 'find . -exec rm -rf / \\;', 'ls | rm -rf /',
]);
table('allow', [
  'find build -exec rm -rf {} +', 'echo build | xargs rm -rf', 'ls /; rm -rf build', 'ls / || rm -rf build', 'ls / && rm -rf build',
  'rm -rf build | ls ~',
]);
// AC4: PowerShell parameters with en dash, em dash, horizontal bar
table('deny', [
  'Remove-Item \u2013Recurse \u2013Force C:\\', 'Remove-Item \u2013r \u2013fo ~', 'Remove-Item \u2014Recurse \u2014Force C:\\',
  'rd \u2013Recurse \u2013Force C:\\', 'Remove-Item \u2015Recurse \u2015Force C:\\',
], 'PowerShell');
table('deny', ['pwsh -c "Remove-Item \u2013Recurse \u2013Force C:\\"']);
table('allow', ['Remove-Item \u2013Recurse \u2013Force .\\build'], 'PowerShell');
// AC5: ${HOME}
table('deny', ['rm -rf ${HOME}', 'rm -rf "${HOME}"', 'sudo rm -rf ${HOME}']);
table('deny', ['Remove-Item -Recurse -Force ${HOME}'], 'PowerShell');
table('allow', ['rm -rf ${HOME}/build']);
// AC6: Remove-Item fed by an earlier pipeline stage
table('deny', [
  'Get-Item C:\\ | Remove-Item -Recurse -Force', 'Get-ChildItem ~ | Remove-Item -Recurse -Force', 'Get-Item $HOME | Remove-Item -Recurse -Force',
  'Get-ChildItem C:\\ | Where-Object { $_.Name } | Remove-Item -Recurse -Force', 'Get-Item C:\\ | ri -Recurse -Force',
], 'PowerShell');
table('allow', ['Get-ChildItem .\\build | Remove-Item -Recurse -Force', 'Get-ChildItem C:\\; Remove-Item -Recurse -Force .\\build',
  'Remove-Item -Recurse -Force x | Get-ChildItem C:\\'], 'PowerShell');
// AC7: drive-root spellings
table('deny', ['cmd /c rd /s /q C:\\\\', 'cmd /c "rd /s /q C:\\."', 'cmd /c rd /s /q C:\\*']);
table('deny', ['cmd /c rd /s /q C:\\.', 'Remove-Item -Recurse -Force C:\\*', 'Remove-Item -Recurse -Force D:\\.', 'Remove-Item -Recurse -Force C:/*'], 'PowerShell');
table('allow', ['cmd /c rd /s /q C:\\\\build']);
table('allow', ['Remove-Item -Recurse -Force C:\\build\\*', 'Start-Process cmd -ArgumentList "/c rd /s /q C:\\temp\\build"'], 'PowerShell');
// AC8: ri, del, erase
table('deny', ['ri -Recurse -Force C:\\', 'del -Recurse -Force C:\\', 'erase -Recurse -Force ~', 'del -r -fo *', 'ri -Recurse -Force $HOME'], 'PowerShell');
table('deny', ['pwsh -c "del -Recurse -Force C:\\"']);
table('allow', ['del .\\file.txt', 'ri -Recurse -Force .\\build', 'erase -Recurse -Force .\\tmp'], 'PowerShell');
// Review round 2: pipe at the end of a Bash line, PowerShell `| &`, dd re-arming
table('deny', ['echo / |\nxargs rm -rf', 'find ~ -print0 |\n  xargs -0 rm -rf', 'echo / |\r\nxargs rm -rf', 'echo / |&\nxargs rm -rf', 'dd x dd\nof=/dev/sda', 'dd dd \nof=/dev/']);
table('allow', ['echo build |\nxargs rm -rf', 'echo / |\nls\nrm -rf build', 'echo / \nxargs rm -rf']);
table('deny', ['Get-Item C:\\ | & Remove-Item -Recurse -Force'], 'PowerShell');
table('allow', ['Get-Item .\\build | & Remove-Item -Recurse -Force'], 'PowerShell');
// AC9: timing (500 KB one-line hostile shapes)
scanTimed('dd x repeated', 'dd x '.repeat(KB500 / 5), 'allow');
scanTimed('dd x repeated, ending in a device write', 'dd x '.repeat(KB500 / 5) + 'dd if=/dev/zero of=/dev/sda', 'deny');
scanTimed('find build -delete repeated', 'find build -delete '.repeat(KB500 / 19), 'allow');
scanTimed('echo build | xargs rm -rf repeated', 'echo build | xargs rm -rf '.repeat(KB500 / 25), 'allow');
scanTimed('Get-Item x | Remove-Item repeated', 'Get-Item x | Remove-Item -Recurse -Force '.repeat(KB500 / 41), 'allow', 'PowerShell');
scanTimed('del -Recurse -Force x repeated', 'del -Recurse -Force x '.repeat(KB500 / 21), 'allow', 'PowerShell');
// dd equivalence with the old regex
table('allow', ['dd if=x' + NL + 'of=/dev/sda', 'add of=/dev/sda']);
table('deny', ['dd' + NL + 'of=/dev/sda', 'DD if=/dev/zero OF=/dev/sda', 'dd if=/dev/zero of=/dev/sda', 'mkfs.ext4 /dev/sda']);

// ==== #65: git scan gaps (linear push rules, git.exe, quoted options, ANSI-C quotes, continuations, mentions) ====
{
  const PS = 'PowerShell';
  const BS = '\\';
  const rep = (s) => s.repeat(Math.ceil(KB500 / s.length));
  const FORCE = 'Force push rewrites remote history';
  const MAIN = 'Pushing directly to main/master';

  // Task 1: linear push rules (AC1, AC8)
  for (const tool of ['Bash', PS]) {
    timedRun('push x repeated', rep('git push x '), 'allow', tool);
    timedRun('push x repeated + --force', rep('git push x ') + '--force', 'ask', tool, FORCE);
    timedRun('push x repeated + main', rep('git push x ') + 'main', 'ask', tool, MAIN);
    timedRun('push x newline repeated', rep('git push x \n'), 'allow', tool);
  }

  // Task 2: git.exe (AC3, AC8)
  for (const tool of ['Bash', PS]) {
    sameAsk('git.exe push --force origin feature', 'git push --force origin feature', tool);
    sameAsk('git.exe reset --hard', 'git reset --hard', tool);
    sameAsk('git.exe -C ../repo push origin main', 'git push origin main', tool);
    sameAsk('git.exe branch -D old', 'git branch -D old', tool);
    table('allow', ['git.exe status'], tool);
    timedRun('git.exe push x repeated', rep('git.exe push x '), 'allow', tool);
  }

  // Task 3: quoted global option words (AC4, AC8)
  for (const tool of ['Bash', PS]) {
    sameAsk('git "-C" ../repo reset --hard', 'git reset --hard', tool);
    sameAsk("git '--no-pager' reset --hard", 'git reset --hard', tool);
    sameAsk('git "--git-dir=../repo/.git" push --force origin feature', 'git push --force origin feature', tool);
    timedRun('git "-C" x push y repeated', rep('git "-C" x push y '), 'allow', tool);
  }
  sameAsk("git $'-C' ../repo reset --hard", 'git reset --hard');

  // Task 4: ANSI-C quoting (AC5)
  table('ask', ["git -C $'a\\'' reset --hard && echo don\\'t", "git -C $'a\\'' reset --hard # it's"]);

  // Task 5: line continuations (AC2, AC8)
  sameAsk(`git ${BS}\n push --force origin feature`, 'git push --force origin feature');
  sameAsk(`git -C ../repo ${BS}\n reset --hard`, 'git reset --hard');
  sameAsk(`git push origin ${BS}\n  --force`, 'git push origin --force');
  sameAsk(`git push ${BS}\n  origin main`, 'git push origin main');
  sameAsk(`git reset ${BS}\n  --hard`, 'git reset --hard');
  sameAsk('git `\n push --force origin feature', 'git push --force origin feature', PS);
  sameAsk('git reset `\n  --hard', 'git reset --hard', PS);
  timedRun('git \\<LF> push x repeated', rep(`git ${BS}\n push x `), 'allow', 'Bash');
  timedRun('git `<LF> push x repeated', rep('git `\n push x '), 'allow', PS);

  // Task 6: quoted git mention (AC6, AC8, AC9)
  for (const tool of ['Bash', PS]) {
    table('allow', ['git log --grep "git -C it\'s"'], tool);
    timedRun('grep mention repeated', rep('git log --grep "git -C it\'s" '), 'allow', tool);
  }
  table('ask', ['sh -c "git -C \\"a\'b\\" reset --hard"', 'ssh host "git -C x" "reset --hard"']);
  // Round 2: an unparseable word in a quoted mention must not hide a rule hit (cmd /c treats ' as an ordinary character)
  table('ask', [
    'cmd /c "git -C C:/Users/O\'Brien/repo reset --hard"',
    'cmd.exe /c "git -C C:/Users/O\'Brien/repo push --force origin feature"',
    'cmd //c "git -C C:/O\'Brien/repo clean -fdx"',
    'ssh host "git -C it\'s" "x\' reset --hard"',
  ]);
  table('ask', [
    'cmd /c "git -C C:\\Users\\O\'Brien\\repo reset --hard"',
    'cmd /c "git -C C:\\Users\\O\'Brien\\repo push origin main"',
    'Start-Process cmd -ArgumentList "/c git -C C:\\O\'Brien\\r reset --hard"',
  ], PS);
  table('ask', ['ssh host \'git -C "a\' \'b" reset --hard\'']);

  // Task 7: git <safe global options> commit is a text command (AC7, AC9)
  table('allow', ['git -C ../repo commit -m "never git push --force to main"', 'git commit -m "never git push --force to main"']);
  table('deny', ['git -c core.editor=x commit -m "rm -rf / "', 'git -C "$(rm -rf /)" commit -m "x"']);
  table('ask', ['git -C ../repo commit -m "x" && git push origin main']);

  // Task 8: other rules keep timing, force-with-lease stays quiet (AC8, AC9)
  for (const tool of ['Bash', PS]) {
    for (const unit of ['git reset x ', 'git clean -x ', 'git branch -d x ', 'git checkout x ']) timedRun(`${unit.trim()} repeated`, rep(unit), 'allow', tool);
    // `--staged` with more words than the reader's cap: it cannot rule out a later `-W`, so it fails closed.
    timedRun('restore --staged x repeated', rep('git restore --staged x '), 'ask', tool, 'local changes');
  }
  table('allow', ['git push --force-with-lease origin feature']);
}

// ==== #76: remaining git gaps (quote idiom, force/dot end, clean, checkout/restore paths) ====
{
  const PS = 'PowerShell';
  const rep = (s) => s.repeat(Math.ceil(KB500 / s.length));
  const LOCAL = 'local changes';
  const askLocal = (command, tool) => test(`#76 ${tool} ask (local changes): ${command}`, () => {
    const r = run(command, tool);
    assert.strictEqual(decisionOf(r), 'ask');
    assert.ok(reasonOf(r).includes(LOCAL), reasonOf(r));
  });
  table('ask', ["bash -c 'git -C \"it'\"'\"'s dir\" reset --hard'"]);
  for (const tool of ['Bash', PS]) {
    sameAsk('git push origin x --force)', 'git push --force', tool);
    sameAsk('git push origin x --force"', 'git push --force', tool);
    table('allow', ['git push origin x --force-with-lease)', 'git push origin x --force-with-lease"'], tool);
    for (const c of ['git clean --force', 'git clean -d --force', 'git clean -d -f', 'git clean -fd', 'git clean -fdx']) sameAsk(c, 'git clean -f', tool);
    table('allow', ['git clean -n'], tool);
    for (const sp of [' ', '\u00a0', '\u2003', '\u3000', '\ufeff']) {
      sameAsk(`git clean ${sp}-f`, 'git clean -f', tool);
      sameAsk(`git clean${sp}${sp}-fdx`, 'git clean -f', tool);
    }
    for (const c of ['git restore --staged a.js --worktree', 'git restore --staged a.js -W', 'git restore a.js -S -W']) askLocal(c, tool);
    table('allow', ['git restore --staged a.js'], tool);
    for (const c of ['git restore a.js --staged', 'git restore src/a.js\ngit log -S foo --oneline', 'git restore src/a.js\nls -S',
      'git restore src/a.js\nsort -S 1M x', 'git restore src/a.js # see -S', 'git restore src/a.js # -S',
      'git restore src/a.js\nSelect-String -Path x -Pattern y -SimpleMatch', 'git restore -sStaging a.js']) askLocal(c, tool);
    table('allow', ['git restore -sHEAD --staged a.js'], tool);
    sameAsk('cmd /c "git checkout ."', 'git checkout .', tool);
    sameAsk('cmd /c "git restore -- ."', 'git checkout .', tool);
    for (const c of ['git checkout -- src/a.js', 'git checkout HEAD -- src/a.js']) askLocal(c, tool);
    table('allow', ['git checkout main', 'git checkout -b x', 'git checkout x'], tool);
    for (const c of ['git restore src/a.js', 'git restore -- src/a.js', 'git restore --source=HEAD~1 src/a.js', 'git restore --staged --worktree src/a.js']) askLocal(c, tool);
    table('allow', ['git restore --staged src/a.js', 'git restore -S src/a.js'], tool);
    timedRun('restore x repeated', rep('git restore x '), 'ask', tool, LOCAL);
    timedRun('checkout -- x repeated', rep('git checkout -- x '), 'ask', tool, LOCAL);
  }
  table('allow', ['git reset HEAD~1', 'git reset --soft HEAD~1', 'git reset --mixed HEAD~1']);
  table('ask', ['git reset --hard HEAD~1']);
}

// ==== #73 delete-scan over-blocking (own block) ====
// AC1, AC4, AC5: find -exec rm with a name filter on .
table('allow', ['find . -name __pycache__ -exec rm -rf {} +']);
table('deny', ['find . -exec rm -rf {} +', 'find ~ -name __pycache__ -exec rm -rf {} +']);
// AC3: find -delete judged with the filter at the moment -delete is read
// Moved from deny (#72) to allow: the name filter picks files inside the current folder and the folder itself is not wiped.
table('allow', ["find . -name '*.tmp' -delete", "find ./src -name '*.pyc' -delete", 'find . -name x -delete -o -print']);
table('deny', ['find . -delete', 'find . -type f -delete', "find . -name '*' -delete", "find / -name '*.bak' -delete", "find .. -name '*.bak' -delete",
  'find . -delete -name x', 'find . -name x -o -delete', 'find . -name x ! -name y -delete', 'find . -name x -printf . -delete']);
// AC1: pipe carry from a filtered find stage
table('allow', ['find . -name "*.bak" | xargs rm -rf']);
table('deny', ['find . | xargs rm -rf', 'echo . | xargs rm -rf', 'find $HOME -name "*.bak" | xargs rm -rf',
  'find . -name x -printf . | xargs rm -rf']);
// AC1: grep -l stage
table('allow', ['grep -rl foo . | xargs rm -rf']);
table('deny', ['grep -rl foo / | xargs rm -rf', 'grep -rl foo ~ | xargs rm -rf', 'grep -r foo . | xargs rm -rf', 'grep -rlv foo . | xargs rm -rf']);
// AC1: Get-ChildItem stage (PowerShell)
table('allow', ['Get-ChildItem . -Recurse -Include *.tmp | Remove-Item -Recurse -Force'], 'PowerShell');
table('deny', ['Get-ChildItem . | Remove-Item -Recurse -Force', 'Get-ChildItem C:\\ -Recurse -Include *.tmp | Remove-Item -Recurse -Force',
  'Get-ChildItem $HOME -Recurse -Include *.tmp | Remove-Item -Recurse -Force', 'Get-ChildItem . -Include * | Remove-Item -Recurse -Force'], 'PowerShell');
// AC2, AC6: grouping characters inside quotes are literal
table('allow', ['git add . && git commit -m "wip (temp)" && rm -rf build']);
table('deny', ['git add . && git commit -m "wip (temp)" && rm -rf /', '(echo /) | xargs rm -rf', 'echo $(echo /) | xargs rm -rf']);
// AC2, AC6: a trailing comment is clean
table('allow', ['tar -czf out.tgz . && rm -rf build # done']);
table('deny', ['tar -czf out.tgz . && rm -rf ~ # done', 'echo "/" | xargs rm -rf # x']);
// AC2, AC6: simple ${NAME}
table('allow', ['Set-Location ${HOME}; Remove-Item -Recurse -Force .\\obj'], 'PowerShell');
table('deny', ['Set-Location ${HOME}; Remove-Item -Recurse -Force C:\\'], 'PowerShell');
// AC7, AC8: a PowerShell newline ends a statement unless the line ends in | or ,
table('allow', ['Get-Item C:\\ | Select-Object -First 5' + NL + 'Remove-Item -Recurse -Force .\\build',
  'Remove-Item -Recurse -Force x' + NL + 'Get-ChildItem C:\\'], 'PowerShell');
table('deny', ['Get-Item C:\\ |' + NL + 'Remove-Item -Recurse -Force', 'Remove-Item -Recurse -Force x' + NL + 'Remove-Item -Recurse -Force C:\\',
  'Get-Item C:\\' + NL + '| Remove-Item -Recurse -Force', 'Remove-Item -Force x,' + NL + 'C:\\ -Recurse'], 'PowerShell');
// AC9: was a known limit (the pipe carry ended at the ; inside a loop body); closed in #75, so the row now denies (see the #75 block)
table('deny', ['find / -print | while read f; do rm -rf "$f"; done']);
// Round 2: find's , operator and ( ) groups drop the filter exemption
table('deny', ['find . -name x , -delete', 'find . -name x , -exec rm -rf {} +', 'find . -name x , -print | xargs rm -rf',
  "find . '(' -true -o -name x ')' -delete", 'find . "(" -type f -o -name x ")" -delete',
  "find . '(' -type d -o -name x ')' -exec rm -rf {} +", "find . '(' -type f -o -name x ')' -print | xargs rm -rf"]);
// Round 2: the filtered . only counts for the stage right before the delete
table('deny', ['Get-ChildItem . -Recurse -Include *.tmp | Select-Object -ExpandProperty Directory | Remove-Item -Recurse -Force',
  'Get-ChildItem . -Recurse -Include *.tmp | % Directory | Remove-Item -Recurse -Force'], 'PowerShell');
table('deny', ["find . -name '*.tmp' | xargs dirname | xargs rm -rf"]);
// Round 2: match-everything patterns are not filters
table('deny', ["find . -regex '.+' -delete", "find . -name '[a-z]*' -delete", "find . -name '' -delete", "grep -rl -e foo -e '' . | xargs rm -rf"]);
// Round 2: bash ${...} with : stays unclean; PowerShell ${env:...} is clean
table('deny', ['ls / && rm -rf ${PWD:0:1}']);
table('allow', ['Set-Location ${env:HOME}; Remove-Item -Recurse -Force .\\obj'], 'PowerShell');
// Round 2: more filter branches
table('allow', ['find . -iname x -or -name y -delete']);
table('allow', ['grep -r --files-with-matches foo . | xargs rm -rf']);
table('allow', ['Get-ChildItem . -Recurse -Include:*.tmp | Remove-Item -Recurse -Force', 'Get-ChildItem . -Recurse -Filter *.tmp | Remove-Item -Recurse -Force',
  'Get-ChildItem . -Recurse -Filter:*.tmp | Remove-Item -Recurse -Force'], 'PowerShell');
table('deny', ['find . -not -name x -delete', 'find . -name x -or -delete', 'find . -iname x -o -delete'], );
table('deny', ['Get-ChildItem . -Recurse -Inc *.tmp | Remove-Item -Recurse -Force'], 'PowerShell');
// Round 3: isFilterPattern is linear (an unclosed [ is a literal); 500 KB inputs
const BR = '['.repeat(KB500);
scanTimed('find -name of 500 KB of [', 'find . -name ' + BR + ' -delete', 'allow');
scanTimed('find -name of 500 KB of [, quoted', "find . -name '" + BR + "' -delete", 'allow');
scanTimed('find -name of [a[a... 500 KB', 'find . -name ' + '[a'.repeat(KB500 / 2) + ' -delete', 'allow');
scanTimed('grep pattern of 500 KB of [', 'grep -rl ' + BR + ' . | xargs rm -rf', 'allow');
scanTimed('grep -e of 500 KB of [', 'grep -rl -e ' + BR + ' . | xargs rm -rf', 'allow');
scanTimed('Get-ChildItem -Include of 500 KB of [', 'Get-ChildItem . -Recurse -Include ' + BR + ' | Remove-Item -Recurse -Force', 'allow', 'PowerShell');
scanTimed('Get-ChildItem -Include: of 500 KB of [', 'Get-ChildItem . -Recurse -Include:' + BR + ' | Remove-Item -Recurse -Force', 'allow', 'PowerShell');
scanTimed('grep regex pattern of 500 KB of [', 'grep -rl ' + '[a'.repeat(KB500 / 2) + ' . | xargs rm -rf', 'allow');
table('allow', ["find . -name '[' -delete", "find . -name 'a[b' -delete"]);
// Round 3: PowerShell leading | keeps a filtered . that a transform stage consumed
table('deny', [
  'Get-ChildItem . -Recurse -Include *.tmp' + NL + '| Select-Object -ExpandProperty Directory' + NL + '| Remove-Item -Recurse -Force',
  'Get-ChildItem . -Recurse -Include *.tmp\r\n| Select-Object -ExpandProperty Directory\r\n| Remove-Item -Recurse -Force',
  'Get-ChildItem . -Recurse -Include *.tmp | Select-Object -ExpandProperty Directory' + NL + '| Remove-Item -Recurse -Force',
  'Get-ChildItem . -Recurse -Include *.tmp' + NL + '| Select-Object -ExpandProperty Directory | Remove-Item -Recurse -Force'], 'PowerShell');
table('allow', ['Get-ChildItem . -Recurse -Include *.tmp' + NL + '| Remove-Item -Recurse -Force',
  'Get-ChildItem . -Recurse -Include *.tmp' + NL + NL + '| Remove-Item -Recurse -Force'], 'PowerShell');
// Round 3: an output action before the filter prints every entry
table('deny', ['find . -print -name x | xargs rm -rf', 'find . -print0 -name x | xargs -0 rm -rf', 'find . -ls -name x | xargs rm -rf',
  'find . -exec echo {} + -name x | xargs rm -rf', 'find . -print -name x -delete']);
table('allow', ['find . -name x -print | xargs rm -rf', 'find . -name x -print0 | xargs -0 rm -rf']);
// Round 3 (minor): match-everything grep / regex patterns, abbreviated --invert-match, a later -L
table('deny', ["grep -rl 'x*' . | xargs rm -rf", "grep -rlE 'foo|' . | xargs rm -rf", "grep -rl 'foo\\|' . | xargs rm -rf", "find . -regex '.*x*' -delete",
  'grep -rl --invert foo . | xargs rm -rf', 'grep -rl --inv foo . | xargs rm -rf', 'grep -rl -L foo . | xargs rm -rf', 'grep -rlL foo . | xargs rm -rf',
  'grep -rl --files-without-match foo . | xargs rm -rf']);
table('allow', ["grep -rl 'foo.*bar' . | xargs rm -rf", 'grep -L foo -l -r bar . | xargs rm -rf', "find . -regex '.*[.]tmp' -delete"]);
table('deny', ["find . -regex 'x|' -delete"]);

// ==== #78: git rules: Unicode spaces, checkout -f, switch --discard-changes, stash drop/clear, clean after a path, restore gaps ====
{
  const PS78 = 'PowerShell';
  const rep78 = (s) => s.repeat(Math.ceil(KB500 / s.length));
  const LC = 'local changes';
  const NBSP = '\u00A0';
  const run78 = (name, fn) => test(`#78 ${name}`, fn);
  for (const tool of ['Bash', PS78]) {
    // Task 1: stdin keeps multi-byte characters whole across chunk boundaries (AC8)
    sameAsk('git clean' + NBSP.repeat(100000) + '-f', 'git clean -f', tool);
    sameAsk(' git clean' + NBSP.repeat(100000) + '-f', 'git clean -f', tool);
    timedRun('78 git clean + 3-byte spaces + -f', 'git clean' + '\u3000'.repeat(Math.ceil(KB500 / 3)) + '-f', 'ask', tool, 'untracked');
    // Task 2: Unicode spaces separate words in the git walk (AC1, AC9)
    for (const S of ['\u00A0', '\u2003', '\u3000']) {
      sameAsk('git -C x' + S + 'reset --hard', 'git reset --hard', tool);
      sameAsk('git --no-pager' + S + 'reset --hard', 'git reset --hard', tool);
    }
    // U+0085 is a PowerShell word break (not a Bash one): ask on PowerShell
    if (tool === PS78) {
      for (const c of ['git -C x\u0085reset --hard', 'git reset\u0085--hard', 'git clean\u0085-f', 'git stash\u0085drop', 'git checkout\u0085-f main']) {
        test(`#78 ${tool} ask: ${JSON.stringify(c)}`, () => { assert.strictEqual(decisionOf(run(c, tool)), 'ask'); });
      }
    }
    // A Unicode space inside an option value never hides the real subcommand (ask on both tools)
    for (const c of ['git -C my\u00A0dir reset --hard', 'git -c user.name=John\u00A0Doe push --force', 'git -C a\u00A0b clean -fd', 'git -C a\u00A0b checkout .',
      'git --git-dir a\u00A0b reset --hard', 'git -C a\u3000b push origin main', 'git -C a\uFEFFb reset --hard']) {
      test(`#78 ${tool} ask: ${JSON.stringify(c)}`, () => { assert.strictEqual(decisionOf(run(c, tool)), 'ask'); });
    }
    table('allow', ['git -C x status', 'git -C x' + NBSP + 'status'], tool);
    timedRun('78 -C x repeated + reset --hard', rep78('git -C x ') + 'reset --hard', 'ask', tool, 'reset --hard');
    // one giant ASCII word on the original text: fails closed (too complex), as on BASE, and stays fast
    timedRun('78 ideographic-space git -C x status repeated', rep78('git\u3000-C\u3000x\u3000status\u3000'), 'ask', tool, 'too complex');
    // Task 3: checkout -f (AC2, AC1, AC9)
    for (const c of ['git checkout -f', 'git checkout -f main', 'git checkout --force main', 'git checkout main -f', 'git -C x checkout -f main', 'git checkout' + NBSP + '-f main']) {
      test(`#78 ${tool} ask: ${JSON.stringify(c)}`, () => { const r = run(c, tool); assert.strictEqual(decisionOf(r), 'ask'); assert.ok(reasonOf(r).includes(LC), reasonOf(r)); });
    }
    sameAsk('git checkout -f main', 'git checkout -f main', tool);
    table('allow', ['git checkout main', 'git checkout -b fix-login'], tool);
    timedRun('78 checkout -q x repeated', rep78('git checkout -q x '), 'allow', tool);
    // Task 4: switch (AC3, AC9)
    for (const c of ['git switch --discard-changes main', 'git switch -f main', 'git switch --force main', 'git switch main --discard-changes']) {
      test(`#78 ${tool} ask: ${JSON.stringify(c)}`, () => { const r = run(c, tool); assert.strictEqual(decisionOf(r), 'ask'); assert.ok(reasonOf(r).includes(LC), reasonOf(r)); });
    }
    table('allow', ['git switch main', 'git switch -c feature'], tool);
    timedRun('78 switch x repeated', rep78('git switch x '), 'allow', tool);
    // Task 5: stash drop / clear (AC4, AC1, AC9)
    for (const c of ['git stash drop', 'git stash drop 1', 'git stash clear', 'git -C x stash drop', 'git stash' + NBSP + 'drop']) {
      test(`#78 ${tool} ask: ${JSON.stringify(c)}`, () => { const r = run(c, tool); assert.strictEqual(decisionOf(r), 'ask'); assert.ok(reasonOf(r).includes('stash'), reasonOf(r)); });
    }
    sameAsk('git stash drop', 'git stash drop', tool);
    table('allow', ['git stash', 'git stash pop', 'git stash list', 'git stash apply', 'git stash show'], tool);
    timedRun('78 stash x repeated', rep78('git stash x '), 'allow', tool);
    timedRun('78 stash + 500 KB spaces + drop', 'git stash' + ' '.repeat(KB500) + 'drop', 'ask', tool, 'stash');
    // Task 6: clean with a force flag after a path (AC5, AC9)
    for (const c of ['git clean src -f', 'git clean -d src -f', 'git clean src --force']) sameAsk(c, 'git clean -f', tool);
    table('allow', ['git clean -n', 'git clean -n src'], tool);
    timedRun('78 clean x repeated', rep78('git clean x '), 'allow', tool);
    timedRun('78 clean x repeated + -f', rep78('git clean x ') + '-f', 'ask', tool, 'untracked');
    // Task 7: abbreviated --worktree (AC6)
    for (const c of ['git restore --work --staged a.js', 'git restore --worktr -S a.js', 'git restore --w --staged a.js']) {
      test(`#78 ${tool} ask: ${JSON.stringify(c)}`, () => { const r = run(c, tool); assert.strictEqual(decisionOf(r), 'ask'); assert.ok(reasonOf(r).includes(LC), reasonOf(r)); });
    }
    table('allow', ['git restore --staged a.js'], tool);
    // Task 8: --pathspec-from-file names paths (AC7, AC9)
    for (const c of ['git restore --pathspec-from-file=list.txt', 'git restore --source=HEAD --pathspec-from-file=list.txt']) {
      test(`#78 ${tool} ask: ${JSON.stringify(c)}`, () => { const r = run(c, tool); assert.strictEqual(decisionOf(r), 'ask'); assert.ok(reasonOf(r).includes(LC), reasonOf(r)); });
    }
    table('allow', ['git restore --staged --pathspec-from-file=list.txt'], tool);
    timedRun('78 restore --staged --pathspec-from-file repeated', rep78('git restore --staged --pathspec-from-file=x\n'), 'allow', tool);
  }
  // Task 9: Bash backslash-newline continuation in restore (AC10)
  const CONT = 'git restore \\\n';
  table('allow', [CONT + '--staged a.js'], 'Bash');
  run78('Bash ask: git restore backslash-newline a.js', () => { const r = run(CONT + 'a.js', 'Bash'); assert.strictEqual(decisionOf(r), 'ask'); assert.ok(reasonOf(r).includes(LC), reasonOf(r)); });
  timedRun('78 restore continuation repeated', rep78(CONT + '--staged a.js\n'), 'allow', 'Bash');
}

// ---- #75 block ----------------------------------------------------------------------------------------------------------
// AC3, AC4: dd split over lines with a trailing backslash is one line
table('deny', [
  'dd if=/dev/zero bs=1M \\' + NL + 'of=/dev/sda',
  'sudo dd if=img.iso \\' + NL + '  of=/dev/sdb bs=4M',
  'dd \\' + NL + 'if=/dev/zero \\' + NL + 'of=/dev/sda',
  'dd if=/dev/zero bs=1M \\\r\nof=/dev/sda',
]);
table('allow', ['dd if=/dev/zero of=disk.img bs=1M \\' + NL + 'count=10', 'dd if=x' + NL + 'of=/dev/sda']);
// AC1, AC2: a pipe into a while loop hands its target to every delete in the body
table('deny', [
  'find / -print | while read f; do rm -rf "$f"; done',
  'find ~ -print | while IFS= read -r f; do echo "$f"; rm -rf "$f"; done',
  'find / -print |' + NL + 'while read f' + NL + 'do' + NL + '  rm -rf "$f"' + NL + 'done',
]);
table('deny', [
  'find / -name x | while read f; do for g in a b; do echo; done; rm -rf "$f"; done',
  'find / -name x | while read f; do while read g; do :; done < x; rm -rf "$f"; done',
  'find / -name x | while read f; do if true; then for g in a; do :; done; fi; rm -rf "$f"; done',
  'find / -name x | while read f; do for g in a; do for h in b; do :; done; done; rm -rf "$f"; done',
]);
table('allow', ['find . -name \'*.bak\' | while read f; do rm -rf "$f"; done', 'echo build | while read f; do rm -rf "$f"; done',
  'find / -name x | while read f; do for g in a; do :; done; done; rm -rf build']);
// AC5, AC6: home with a trailing separator, $env:HOME, drive root with *.*
const RIF = 'Remove-Item -Recurse -Force ';
table('deny', ['$HOME\\', '${HOME}\\', '$HOME/', '~\\', '$env:USERPROFILE\\', '$env:HOMEDRIVE\\', '$env:HOME', '${env:HOME}', '$env:HOME\\',
  'C:\\*.*', 'C:/*.*', 'd:\\*.*'].map((t) => RIF + t).concat('Get-ChildItem $env:HOME -Recurse -Include *.tmp | Remove-Item -Recurse -Force'), 'PowerShell');
table('deny', ['rm -rf $HOME/', 'rm -rf ${HOME}/', 'rm -rf "$HOME/"']);
table('allow', ['$HOME\\build', '${HOME}\\build', '~\\build', '$env:HOME\\build', 'C:\\build\\*.*'].map((t) => RIF + t), 'PowerShell');
table('allow', ['rm -rf ${HOME}/build']);
// AC7: regex patterns that match everything are no filter
table('deny', ["grep -rlE '(foo)?' . | xargs rm -rf", "grep -rlE 'x{0,}' . | xargs rm -rf", "grep -rl '[a]*x*' . | xargs rm -rf",
  "grep -rl 'x*[ab]*' . | xargs rm -rf"]);
table('allow', ['grep -rl foo . | xargs rm -rf', "grep -rl 'foo[0-9]' . | xargs rm -rf"]);
// AC8: a pattern attached to its option, an empty quote after -e, a pattern file
table('deny', ["grep -rl --regexp='' foo . | xargs rm -rf", 'grep -rl --regexp= foo . | xargs rm -rf', "grep -rl -e'' foo . | xargs rm -rf",
  "grep -rl -e '' src . | xargs rm -rf", 'grep -rl -f pats . | xargs rm -rf', 'grep -rl --file=pats . | xargs rm -rf']);
table('deny', ['grep -rl -fpats foo . | xargs rm -rf', 'grep -rl -ex* foo . | xargs rm -rf', 'grep -rlfpats foo . | xargs rm -rf', 'grep -rl -efoo . | xargs rm -rf']);
table('allow', ['grep -rl -e foo . | xargs rm -rf', 'grep -rl --regexp=foo . | xargs rm -rf']);
// A home word followed by a backslash and a space stays denied (fail closed): PowerShell run from the Bash tool reads it as two arguments.
// The 24 cap reads the word without its trailing separators.
table('deny', ['rm -rf $HOME\\ Documents', 'rm -rf ~\\ x', "pwsh -c 'Remove-Item -Recurse -Force $HOME\\ x'",
  "pwsh -Command 'Remove-Item -Recurse -Force $HOME\\ x'", "powershell -c 'Remove-Item -Recurse -Force $env:USERPROFILE\\ x'"]);
table('deny', [RIF + '$env:USERPROFILE' + '\\'.repeat(12)], 'PowerShell');
// AC9 (#81, fixed): a stage is the delete stage only when its command word is a delete command.
table('deny', ['find . -name x | xargs dirname rm | xargs rm -rf']);
table('deny', ['Get-ChildItem . -Recurse -Include *.tmp | Select-Object -ExpandProperty Directory -OutVariable del | Remove-Item -Recurse -Force'], 'PowerShell');
// AC10: timing (500 KB) for each new check
scanTimed('dd continuation repeated', 'dd if=x \\\n'.repeat(KB500 / 10), 'allow');
scanTimed('dd continuation repeated, ending in a device write', 'dd if=x \\\n'.repeat(KB500 / 10) + 'of=/dev/sda', 'deny');
scanTimed('while loop repeated, harmless', 'echo build | while read f; do rm -rf "$f"; done; '.repeat(KB500 / 45), 'allow');
scanTimed('while loop repeated, ending in a root loop', 'echo build | while read f; do rm -rf "$f"; done; '.repeat(KB500 / 45) + 'find / | while read f; do rm -rf "$f"; done', 'deny');
scanTimed('home with trailing separator repeated, harmless', 'rm -rf ${HOME}/x '.repeat(KB500 / 17), 'allow');
scanTimed('home with trailing separator repeated, ending in a home delete', 'rm -rf ${HOME}/x '.repeat(KB500 / 17) + 'rm -rf ${HOME}/', 'deny');
scanTimed('attached grep -e repeated', "grep -rl -e'x' . ; ".repeat(KB500 / 19) + "grep -rl -e'x' . | xargs rm -rf", 'allow');
scanTimed('attached grep -e repeated, ending in an empty one', "grep -rl -e'x' . ; ".repeat(KB500 / 19) + "grep -rl -e'' . | xargs rm -rf", 'deny');
scanTimed('grep -e with a long space run', "grep -rl -e" + ' '.repeat(KB500) + "'' . | xargs rm -rf", 'deny');

// ==== #84: git rules: checkout paths then -f, --pathspec-from-file, quoted -f, switch quoted -f; -C / -B stay quiet ====
{
  const PS84 = 'PowerShell';
  const rep84 = (s) => s.repeat(Math.ceil(KB500 / s.length));
  const LC84 = 'local changes';
  for (const tool of ['Bash', PS84]) {
    const asks = (cmds) => { for (const c of cmds) test(`#84 ${tool} ask: ${JSON.stringify(c)}`, () => { const r = run(c, tool); assert.strictEqual(decisionOf(r), 'ask'); assert.ok(reasonOf(r).includes(LC84), reasonOf(r)); }); };
    // checkout: force flag after paths, --pathspec-from-file, quoted force
    asks(['git checkout main a.js -f', 'git checkout main a.js b.js -f', 'git checkout HEAD a.js --force', 'git -C x checkout main a.js -f']);
    asks(['git checkout --pathspec-from-file=list.txt', 'git checkout HEAD --pathspec-from-file=list.txt', 'git checkout --pathspec-from-file list.txt']);
    asks(['git checkout "-f" main', "git checkout '-f' main", 'git checkout "--force" main', 'git checkout main a.js "-f"', "git checkout main a.js '--force'"]);
    // switch: quoted force
    asks(['git switch "-f" main', "git switch '-f' main", 'git switch "--force" main']);
    // -C / -B: no rule (the reflog keeps the old tip, the working tree is untouched); everyday commands stay quiet
    table('allow', ['git switch -C feature', 'git switch -C feature origin/main', 'git checkout -B feature', 'git checkout -B feature HEAD~1'], tool);
    table('allow', ['git checkout main', 'git checkout -b fix-login', 'git checkout -q main', 'git checkout "main"', 'git switch main', 'git switch -c feature', 'git switch "main"'], tool);
    // everyday checkouts followed by other commands or redirections with f-flags stay quiet (the later words are not checkout's own arguments)
    table('allow', [
      'git checkout main 2>&1 | Select-Object -First 5',
      'git checkout main\ngit log --oneline | Select-Object -First 5',
      'git checkout -b feat\nGet-ChildItem -File',
      'git checkout main 2>&1 && curl -fsSL https://example.com -o x',
      'git checkout main\nrm -rf dist',
      'git checkout -b fix-x\ngit add -A\ngit commit -m "guard: ask on -f after paths"',
      'git checkout -b feat origin/main && npm test -- --forceExit',
    ], tool);
    table('allow', ['git checkout main a.js ; curl -fsSL x', 'git checkout main a.js && rm -rf dist'], tool);
    asks(['git checkout a b -f', 'git checkout main a.js "x;y" -f', 'git checkout main a.js -f 2>&1','git checkout main\n-f', 'git checkout -b feat origin/main a.js -f']);
    // linear on hostile input
    timedRun('84 checkout a b repeated + -f', rep84('git checkout a b ') + '-f', 'ask', tool, LC84);
    timedRun('84 checkout a b repeated + "-f"', rep84('git checkout a b ') + '"-f"', 'ask', tool, LC84);
    timedRun('84 checkout a b repeated', rep84('git checkout a b '), 'allow', tool);
    timedRun('84 checkout "x" repeated', rep84('git checkout "x" '), 'allow', tool);
    timedRun('84 checkout --pathspec-from-file=x repeated', rep84('git checkout --pathspec-from-file=x '), 'ask', tool, LC84);
    timedRun('84 switch "x" repeated', rep84('git switch "x" '), 'allow', tool);
    timedRun('84 switch "x" repeated + "-f"', rep84('git switch "x" ') + '"-f"', 'ask', tool, LC84);
  }

}

// ==== #82: children globs, $env:SystemDrive, for-loops, cmd del /s ====
{
  const RF = 'Remove-Item -Recurse -Force ';
  // AC1: the issue forms
  table('deny', ['rm -rf ~/*', 'rm -rf $HOME/*', 'rm -rf ./*', 'for f in /*; do rm -rf "$f"; done', 'cmd /c del /s /q C:\\*.*']);
  table('deny', [RF + '~/*', RF + '$env:SystemDrive\\', 'cmd /c del /s /q C:\\*.*'], 'PowerShell');
  // Wildcard-only words (children of .)
  table('deny', ['rm -rf .*', 'rm -rf *.*']);
  table('allow', ['rm -rf *.log']);
  table('allow', ['Get-ChildItem .\\logs | ? Name -like x | Remove-Item -Recurse -Force',
    'Get-ChildItem .\\logs | ? { $_.Length -gt 0 } | Remove-Item -Recurse -Force'], 'PowerShell');
  // Children globs of home, current folder, root, drive root
  table('deny', ['rm -rf ~/.*', 'rm -rf $HOME/.*', 'rm -rf ~//*', 'rm -rf ~/**', 'rm -rf ~/?*', 'rm -rf ./.*', 'rm -rf ./*.*', 'rm -rf /.*',
    "pwsh -c 'Remove-Item -Recurse -Force ~\\*'"]);
  table('deny', ['~\\*', '$HOME\\*.*', '$env:USERPROFILE\\*', '$env:HOME\\*', '$env:HOMEDRIVE\\*', '.\\*', 'C:\\.*'].map((t) => RF + t), 'PowerShell');
  table('allow', ['rm -rf build/*', 'rm -rf ~/tmp/*', 'rm -rf $HOME/tmp/*', 'rm -rf ./build/*', 'rm -rf ~/*.log',
    "pwsh -c 'Remove-Item -Recurse -Force ~\\tmp\\*'"]);
  table('allow', [RF + '~\\tmp\\*', RF + '.\\dist\\*'], 'PowerShell');
  // ${NAME} join with a glob tail
  table('deny', [RF + '${env:USERPROFILE}\\*'], 'PowerShell');
  table('deny', ['rm -rf ${HOME}/*']);
  // $env:SystemDrive
  table('deny', ['$env:SystemDrive', '$env:SYSTEMDRIVE\\', '${env:SystemDrive}\\', '$env:SystemDrive/', '$env:SystemDrive\\*'].map((t) => RF + t), 'PowerShell');
  table('deny', ["pwsh -c 'Remove-Item -Recurse -Force $env:SystemDrive\\'"]);
  table('allow', [RF + '$env:SystemDrive\\temp\\build'], 'PowerShell');
  // Bash for-loops
  table('deny', ['for f in ~/*; do rm -rf "$f"; done', 'for f in $HOME/.*; do rm -rf "$f"; done', 'for f in a /*; do rm -rf "$f"; done',
    'for f in *; do rm -rf "$f"; done', 'for f in /*; do if [ -d "$f" ]; then rm -rf "$f"; fi; done',
    'for f in /*' + NL + 'do' + NL + '  rm -rf "$f"' + NL + 'done']);
  table('allow', ['for f in build/*; do rm -rf "$f"; done', 'for f in *.log; do rm -rf "$f"; done', 'for f in /*; do echo "$f"; done',
    'for f in /*; do echo "$f"; done; rm -rf build']);
  table('deny', ['if true; then for f in /*; do rm -rf "$f"; done; fi', 'for a in x; do for f in ~/*; do rm -rf "$f"; done; done',
    'if false; then :; else for f in *; do rm -rf "$f"; done; fi']);
  table('allow', ['for a in x; do for f in build/*; do rm -rf "$f"; done; done']);
  // cmd del /s of a drive root, in both tools
  for (const tool of ['Bash', 'PowerShell']) {
    table('deny', ['cmd /c del /s C:\\*', 'cmd /c del /s /q D:\\*.*', 'cmd /c del /q /s C:\\', 'cmd /c "erase /s /q C:\\*.*"',
      'Start-Process cmd -ArgumentList "/c del /s /q C:\\*.*"'], tool);
  }
  table('allow', ['cmd /c del /s /q C:\\temp\\*.*', 'cmd /c del /q C:\\*.*'], 'PowerShell');
  // a bare del run closes at a separator
  table('allow', ['del foo.txt; cmd /c dir /s C:\\', 'del foo.txt; xcopy /s src C:\\', 'del /s foo.txt; Get-ChildItem C:\\'], 'PowerShell');
  // for-loop inside a quoted shell call
  table('deny', ['bash -c \'for f in /*; do rm -rf "$f"; done\'', 'bash -c \'for f in ~/*; do rm -rf "$f"; done\'',
    'wsl bash -c \'for f in /*; do rm -rf "$f"; done\'']);
  table('allow', ['bash -c \'for f in build/*; do rm -rf "$f"; done\'', 'bash -c \'for f in /*; do echo "$f"; done\'']);
  // round 3: a quoted `for` word is only a loop head when a target sits in its list, up to the quoted `do`
  table('allow', ['git commit -m "Fix loop for ~" && for d in build dist; do rm -rf "$d"; done',
    'echo "for /"; for d in build dist; do rm -rf "$d"; done', 'echo "for /"; while true; do rm -rf build; sleep 1; done',
    'echo "Cleaning up for ."; for d in build dist; do rm -rf "$d"; done',
    'echo "for /"' + NL + 'for d in build dist; do rm -rf "$d"; done',
    'bash -c \'cd ~ && for f in build/*; do rm -rf "$f"; done\'', 'bash -c \'cd "$HOME" && for f in build/*; do rm -rf "$f"; done\'',
    'bash -c \'ls /; for f in build/*; do rm -rf "$f"; done\'', 'bash -c \'for f in /*; do echo "$f"; done; rm -rf build\'',
    'bash -c \'echo "waiting for ."; rm -rf dist\'']);
  table('deny', ['bash -c \'for f in a /*; do rm -rf "$f"; done\'', 'bash -c \'if true; then for f in ~/*; do rm -rf "$f"; done; fi\'',
    'bash -c \'for a in x; do for f in /*; do rm -rf "$f"; done; done\'',
    'bash -c \'for f in /*; do for x in 1 2; do echo "$x"; done; rm -rf "$f"; done\'']);
  // round 4: a quoted `for` is a loop head only when its second word is `in`
  table('allow', ['bash -c \'echo for /; while true; do rm -rf build; sleep 1; done\'',
    'bash -c \'echo "Cleaning up for ~"; while read d; do rm -rf "$d"; done < list.txt\'', 'bash -c \'echo "for / do"; rm -rf build\'']);
  // known limit: split quoting hides the rm word from the quoted loop rule
  table('allow', ['bash -c \'for f in /*; do \'rm\' -rf "$f"; done\'']);
  // AC10: timing (500 KB) for each new check
  scanTimed('children glob repeated, harmless', 'rm -rf ~/tmp/* '.repeat(KB500 / 15), 'allow');
  scanTimed('children glob repeated, ending in a home glob', 'rm -rf ~/tmp/* '.repeat(KB500 / 15) + 'rm -rf ~/*', 'deny');
  scanTimed('one huge children glob word', 'rm -rf ~/' + '*'.repeat(KB500), 'deny');
  scanTimed('one huge word of brackets after home', 'rm -rf ~/' + '['.repeat(KB500), 'allow');
  scanTimed('one huge braced-home children glob word', 'rm -rf ${HOME}/' + '*'.repeat(KB500), 'deny');
  scanTimed('SystemDrive repeated, harmless', (RF + '$env:SystemDrive\\temp; ').repeat(KB500 / 42), 'allow', 'PowerShell');
  scanTimed('SystemDrive repeated, ending in the drive', (RF + '$env:SystemDrive\\temp; ').repeat(KB500 / 42) + RF + '$env:SystemDrive\\', 'deny', 'PowerShell');
  scanTimed('for-loop repeated, harmless', 'for f in build/*; do rm -rf "$f"; done; '.repeat(KB500 / 41), 'allow');
  scanTimed('for-loop repeated, ending in a root loop', 'for f in build/*; do rm -rf "$f"; done; '.repeat(KB500 / 41) + 'for f in /*; do rm -rf "$f"; done', 'deny');
  scanTimed('for-loop with a huge list', 'for f in ' + '/x '.repeat(KB500 / 3) + '; do rm -rf "$f"; done', 'allow');
  scanTimed('cmd del /s repeated, harmless', 'cmd /c del /s /q C:\\temp\\*.*; '.repeat(KB500 / 29), 'allow', 'PowerShell');
  scanTimed('cmd del /s repeated, ending in a drive root', 'cmd /c del /s /q C:\\temp\\*.*; '.repeat(KB500 / 29) + 'cmd /c del /s /q C:\\*.*', 'deny', 'PowerShell');
}

// ==== #86: git rules: options after redirections, git clean argument reach, fully quoted option words ====
{
  const PS86 = 'PowerShell';
  const rep86 = (s) => s.repeat(Math.ceil(KB500 / s.length));
  const LC86 = 'local changes';
  const UT86 = 'untracked';
  for (const tool of ['Bash', PS86]) {
    const asks86 = (cmds, keyword) => { for (const c of cmds) test(`#86 ${tool} ask (${keyword}): ${JSON.stringify(c)}`, () => { const r = run(c, tool); assert.strictEqual(decisionOf(r), 'ask'); assert.ok(reasonOf(r).includes(keyword), reasonOf(r)); }); };
    // options after redirections
    asks86([
      'git checkout main a.js 2>x -f', 'git checkout main 2>x a.js -f', 'git checkout main a.js 2>&1 -f', 'git checkout main a.js <x --force',
      'git switch main 2>x --discard-changes', 'git switch main 2>x -f', 'git restore --staged a.js 2>x --worktree',
    ], LC86);
    asks86(['git clean src 2>x -f', 'git clean src -f', 'git clean -d src -f', 'git clean src --force', 'git clean -n src 2>x -fd', 'git -C x clean src -f'], UT86);
    if (tool === 'Bash') asks86(['git clean src \\\n-f'], UT86);
    else asks86(['git clean src `\n-f', 'git clean src `\r\n-f'], UT86);
    // clean's arguments end where checkout's do
    table('allow', [
      'git clean -n src\ntail -f log', 'git clean -n\nrm -f x', 'git clean -n src; tail -f log', 'git clean -n src && rm -f x', 'git clean -n src # -f', 'git clean -n src 2>&1 | grep -f pats',
      'git checkout main 2>&1', 'git checkout main a.js 2>&1 | grep -f pats', 'git checkout main a.js > log; rm -f x',
      'git switch main >x', 'git switch main 2>x; rm -f x', 'git restore --staged a.js 2>&1 && echo --worktree',
    ], tool);
    // fully quoted option words
    asks86(['git clean "-f"', "git clean '-fd'", 'git clean "--force"', 'git clean src "-f"'], UT86);
    asks86(['git reset "--hard"', "git reset '--hard' HEAD~1", 'git reset -q --hard', 'git reset HEAD~1 --hard', 'git reset --merge', 'git reset --keep HEAD~1', 'git reset -q HEAD~1 --merge', 'git reset HEAD~1 "--keep"'], 'reset');
    asks86(['git branch "-D" x', "git branch '-D' x"], 'branch');
    asks86(['git checkout "."', "git checkout '.'"], LC86);
    asks86(['git restore --staged "--worktree" a.js', "git restore --staged '-W' a.js", 'git switch "--discard-changes" main', "git switch main '--discard-changes'"], LC86);
    asks86(['git stash "drop"', "git stash 'clear'"], 'stash');
    asks86(['git push "--force" origin feature', "git push origin feature '-f'"], 'Force push');
    // everyday and quoted-safe forms stay quiet
    table('allow', [
      'git reset --soft HEAD~1', 'git reset --mixed HEAD~1', 'git reset HEAD a.js', 'git reset -q', 'git reset "--soft" HEAD~1', 'git clean "-n" src', 'git branch "-d" x',
      'git checkout "main"', 'git switch "main"', 'git stash "pop"', "git stash 'list'", 'git push "--force-with-lease" origin feature', 'git push origin "feature"',
    ], tool);
    // everyday git commands, bare and with common tails, stay quiet
    {
      const everyday86 = [
        'git checkout main', 'git checkout -b feat', 'git switch main', 'git switch -c x',
        'git clean -n', 'git clean -nd',
        'git reset HEAD~1', 'git reset --soft HEAD~1', 'git reset HEAD file.txt',
        'git restore --staged a.js',
        'git stash', 'git stash pop', 'git stash list',
        'git push', 'git push origin feature',
      ];
      const tails86 = ['', ' 2>&1', ' | head', ' && npm test', ' > out.txt'];
      table('allow', everyday86.flatMap((c) => tails86.map((t) => c + t)), tool);
    }
    // linear on hostile input
    timedRun('86 checkout a b 2>x repeated + -f', rep86('git checkout a b 2>x ') + '-f', 'ask', tool, LC86);
    timedRun('86 reset x repeated + --hard', rep86('git reset x ') + '--hard', 'ask', tool, 'reset');
    timedRun('86 clean -n x LF tail -f y LF repeated', rep86('git clean -n x\ntail -f y\n'), 'allow', tool);
    timedRun('86 stash "x" repeated', rep86('git stash "x" '), 'allow', tool);
    timedRun('86 switch main 2>x repeated + -f', rep86('git switch main 2>x ') + '-f', 'ask', tool, LC86);
  }
}

// ==== #81: the delete stage is marked by its command word, not by any delete word
const GCI = 'Get-ChildItem . -Recurse -Include *.tmp | ';
// AC2: a stage that only mentions a delete word no longer keeps the filtered . exemption
table('deny', ['find . -name x | xargs dirname del | xargs rm -rf', 'find . -name x | sudo xargs dirname rm | xargs rm -rf',
  'grep -rl foo . | xargs dirname rm | xargs rm -rf', 'find . -name x | grep -v rm | xargs rm -rf']);
table('deny', [GCI + 'Select-Object -ExpandProperty Directory -OutVariable rm | Remove-Item -Recurse -Force',
  GCI + 'Select-Object -ExpandProperty Directory -OutVariable ri | Remove-Item -Recurse -Force'], 'PowerShell');
// AC3: a middle stage whose command word is a delete command (also behind xargs / sudo) stays a delete stage
table('allow', ['find . -name x | xargs rm -rf | xargs rm -rf', 'find . -name x -print0 | xargs -0 rm -rf | xargs rm -rf',
  'find . -name x | xargs -r rm -rf | xargs rm -rf', 'find . -name x | sudo xargs rm -rf | xargs rm -rf',
  'find . -name x | xargs sudo rm -rf | xargs rm -rf', 'find . -name "*.bak" | xargs rm -rf', 'find . -name x -print0 | xargs -0 rm -rf',
  'grep -rl foo . | xargs rm -rf', "find . -name '*.bak' | sudo xargs rm -rf", "find . -name '*.bak' | xargs sudo rm -rf",
  'find . -name x | xargs -n 1 rm -rf | xargs rm -rf', 'find . -name x | xargs --max-args=1 rm -rf | xargs rm -rf']);
table('allow', [GCI + 'Remove-Item -Recurse -Force', GCI + 'ri -Recurse -Force', GCI + 'rm -Recurse -Force'], 'PowerShell');
// xargs options with a value must not eat the command word
table('deny', ['find . -name x | xargs -I {} dirname rm | xargs rm -rf', 'find . -name x | xargs -I{} dirname rm | xargs rm -rf',
  "find . -name x | xargs -I '{}' dirname rm | xargs rm -rf"]);
// AC4: a quoted rm run never closes at a quoted separator
table('deny', [`bash -c 'for f in build/*; do rm -rf "$f"; done; ls /'`, `bash -c 'for f in build/*; do rm -rf "$f"; ls ~; done'`,
  `bash -c 'for f in build/*; do rm -rf "$f"; done; for g in /*; do echo "$g"; done'`]); // known limit (over-deny): see #81
// AC5: the echoed quoted / is pipe carry
table('deny', [`echo "for /" | bash -c 'while read x; do rm -rf build; done'`]); // known limit (over-deny): see #81
// AC6: the quoted for-loop rule is Bash-only
table('allow', [`wsl bash -c 'for f in /*; do rm -rf "$f"; done'`, `wsl bash -c 'for f in ~/*; do rm -rf "$f"; done'`], 'PowerShell'); // known limit (gap): see #81
// AC7: real wipes stay denied
table('deny', [`bash -c 'for f in /*; do rm -rf "$f"; done; ls /'`, `bash -c 'for f in build/*; do rm -rf "$f"; done; rm -rf /'`,
  `bash -c 'rm -rf build; rm -rf ~'`, `echo / | bash -c 'while read x; do rm -rf "$x"; done'`,
  `find / -print | bash -c 'while read f; do rm -rf "$f"; done'`]);
// AC9: timing. The rows use `rm -f` because an `xargs rm` run is not bare and never closes at `;` (run-closing logic, out of scope).
// The deny row after the next one also denies on BASE through that open run; the sudo and PowerShell rows cover the new check on 500 KB.
table('deny', ['find . -name x | xargs rm -rf; find . -name x | xargs rm -rf']); // known limit (over-deny): see #81 - an xargs rm run is not bare and never closes at ;
// value token that splits into two words: the real command word is dirname
table('deny', ['find . -name x | xargs -E a=rm dirname | xargs rm -rf', "find . -name x | xargs -I '{} rm' dirname '{} rm' | xargs rm -rf"]);
scanTimed('#81 xargs rm stages repeated', 'find . -name x | xargs rm -f; '.repeat(KB500 / 30), 'allow');
scanTimed('#81 xargs rm stages repeated, ending in a dirname rm', 'find . -name x | xargs rm -f; '.repeat(KB500 / 30) + 'find . -name x | xargs dirname rm | xargs rm -rf', 'deny');
scanTimed('#81 many sudo words before a transform', 'find . -name x | ' + 'sudo '.repeat(KB500 / 5) + 'dirname rm | xargs rm -rf', 'deny');
scanTimed('#81 PowerShell Remove-Item stages repeated', (GCI + 'Remove-Item -Recurse -Force; ').repeat(KB500 / 76), 'allow', 'PowerShell');
scanTimed('#81 PowerShell stages repeated, ending in the transform form', (GCI + 'Remove-Item -Recurse -Force; ').repeat(KB500 / 76) + GCI + 'Select-Object -OutVariable del | Remove-Item -Recurse -Force', 'deny', 'PowerShell');
scanTimed('#81 many xargs value options', 'find . -name x | xargs ' + '-n 1 '.repeat(KB500 / 5) + 'dirname rm | xargs rm -rf', 'deny');
scanTimed('#81 xargs -I with 500 KB of blanks', 'find . -name x | xargs -I' + ' '.repeat(KB500) + '{} dirname rm | xargs rm -rf', 'deny');
scanTimed('#81 many xargs flags before rm', 'find . -name x | xargs ' + '-0 '.repeat(KB500 / 3) + 'rm -rf | xargs rm -rf', 'allow');
// tester: everyday allows next to the command-word model, and 500 KB pairs
table('allow', ['rm -rf build', 'rm -rf build dist node_modules', 'rm -rf ./build/*', 'sudo rm -rf dist']);
table('allow', ['for f in build/*; do rm -rf "$f"; done', 'for f in *.tmp; do rm -f "$f"; done', 'for f in ./out/*.o; do rm "$f"; done']);
table('allow', ['ls build | while read f; do rm -rf "build/$f"; done', 'find build -name "*.o" | while read f; do rm -f "$f"; done',
  'cat list.txt | xargs rm -rf', 'ls *.tmp | xargs rm -f']);
table('deny', [`wsl bash -c 'for f in /*; do rm -rf "$f"; done'`]); // AC6: the Bash-tool row stays deny
scanTimed('#81 for loops repeated', 'for f in build/*; do rm -rf "$f"; done; '.repeat(KB500 / 38), 'allow');
scanTimed('#81 for loops repeated, ending in a root loop', 'for f in build/*; do rm -rf "$f"; done; '.repeat(KB500 / 38) + 'for f in /*; do rm -rf "$f"; done', 'deny');
scanTimed('#81 while-read pipes repeated', 'ls build | while read f; do rm -f "build/$f"; done; '.repeat(KB500 / 50), 'allow');
scanTimed('#81 while-read pipes repeated, ending in a root carry', 'ls build | while read f; do rm -f "build/$f"; done; '.repeat(KB500 / 50) + 'echo / | while read x; do rm -rf "$x"; done', 'deny');

// ==== #88: git rules: block comments, escaped quotes and separators, quotes and escapes inside option words, push argument reach ====
{
  const PS88 = 'PowerShell';
  const rep88 = (s) => s.repeat(Math.ceil(KB500 / s.length));
  const LC88 = 'local changes';
  const UT88 = 'untracked';
  const FP88 = 'Force push';
  const asks88 = (tool, cmds, keyword) => { for (const c of cmds) test(`#88 ${tool} ask (${keyword}): ${JSON.stringify(c)}`, () => { const r = run(c, tool); assert.strictEqual(decisionOf(r), 'ask'); assert.ok(reasonOf(r).includes(keyword), reasonOf(r)); }); };
  // AC1: block comments and escaped quotes do not end or hide git's arguments
  asks88(PS88, ['git checkout main a.js <# n #> -f'], LC88);
  asks88(PS88, ['git clean src <# n #> -f', 'git clean src <# n\n#> -f', 'git clean src `"x" ; " -f', 'git clean src "a`" ; " -f'], UT88);
  asks88(PS88, ['git reset HEAD~1 <# n #> --hard', 'git <# n #> reset --hard'], 'reset');
  asks88('Bash', ['git clean src \\"x" ; " -f', 'git clean src "a\\" ; " -f'], UT88);
  asks88('Bash', ["git checkout main a.js \\'x' ; ' -f"], LC88);
  // AC5: escaped separators do not end the arguments
  asks88('Bash', ['git clean src \\; -f', 'git clean src \\| -f', 'git clean src \\& -f'], UT88);
  asks88('Bash', ['git checkout main a.js \\; -f'], LC88);
  asks88('Bash', ['git push origin feature \\; --force'], FP88);
  asks88(PS88, ['git clean src `; -f', 'git clean src `| -f'], UT88);
  asks88(PS88, ['git push origin feature `; --force'], FP88);
  for (const tool of ['Bash', PS88]) {
    // AC6: push reads only its own arguments
    table('allow', [
      'git push origin x; tail -f log', 'git push origin feature && rm -f x', 'git push origin feature && echo --force', 'git push origin feature && git checkout main',
      'git push origin feature | grep -f pats', 'git push origin feature # main', 'git push origin feature\ngit log main', 'git push origin feature #  ls -F',
    ], tool);
    asks88(tool, ['git push origin feature --force', 'git push origin feature 2>x -f'], FP88);
    asks88(tool, ['git push origin main 2>&1 | tail -3', 'git push origin feature:main'], 'main');
  }
  // Round 3: any nesting opener after push makes push read to the line end (fails closed)
  asks88('Bash', [
    'git push origin "$(echo "a;b")" --force', 'git push origin "$(git log -1 --format="%h|%s" | cut -c1-3)" --force',
    'git push origin "`echo "a;b"`" --force', 'git push origin ${x:-a;b} --force', 'git push origin ${x:-a|b} --force',
    'git push origin <(echo a; echo b) --force', 'git push origin >(cat; true) --force', 'git push origin $(case x in a) echo a;; esac) --force',
    'git push origin $(a; b) --force', 'git push origin `a; b` --force', 'git push origin $((1;2)) --force',
  ], FP88);
  asks88(PS88, [
    'git push origin "$(echo "a;b")" --force', 'git push origin {a; b} --force', 'git push origin @{a=1; b=2} --force',
    'git push origin (a; b) --force', 'git push origin $(a; b) --force', 'git push origin @(a; b) --force',
  ], FP88);
  asks88('Bash', ['git push origin "$(echo "a;b")" main', 'git push origin ${x:-a;b} main'], 'main');
  asks88(PS88, ['git push origin {a; b} main', 'git push origin @{a=1; b=2} main'], 'main');
  asks88('Bash', ['git push origin \\\n--force'], FP88);
  asks88(PS88, ['git push origin `\n--force'], FP88);
  // AC2 / AC3 / AC4 / AC6: every git word is read with its quotes and escapes removed (reset and push)
  for (const tool of ['Bash', PS88]) {
    asks88(tool, ['git reset --"hard"', "git reset HEAD~1 --'merge'", 'git re"set" --hard'], 'reset');
    asks88(tool, ['git push --"force" origin feature', "git push origin feature -'f'", 'git p"ush" origin feature --force'], FP88);
    asks88(tool, ['git "push" origin main', 'git push origin m"ain"'], 'main');
  }
  asks88('Bash', ['git reset "--"hard', "git reset $'--hard'", 'git reset --ha\\rd', 'git "re"set --hard', 'git re\\set --hard'], 'reset');
  asks88('Bash', ['git push origin feature \\-\\-force'], FP88);
  asks88(PS88, ['git reset --`hard', 'git re`set --hard'], 'reset');
  asks88(PS88, ['git push origin feature --for`ce'], FP88);
  // AC2 / AC3 / AC4: the other git rules read partly quoted and escaped words too
  for (const tool of ['Bash', PS88]) {
    asks88(tool, ['git clean -"f"', "git clean src -'fd'"], UT88);
    asks88(tool, ['git checkout main a.js -"f"', 'git switch --"discard-changes" main', 'git restore --staged --"worktree" a.js', 'git "checkout" .'], LC88);
    asks88(tool, ['git branch -"D" x'], 'branch');
    asks88(tool, ['git stash dr"op"', "git st'ash' clear"], 'stash');
  }
  asks88('Bash', ['git clean "-"f', "git clean $'-f'", 'git clean -\\f'], UT88);
  asks88('Bash', ['git branch -\\D x'], 'branch');
  asks88('Bash', ["git stash $'drop'"], 'stash');
  asks88('Bash', ['git checkout \\.', "git checkout .''"], LC88);
  asks88(PS88, ['git switch --`discard-changes main', 'git checkout `.', 'git checkout main <# n #> a.js -f'], LC88);
  // round 2: a separator inside a command substitution does not end the outer command's arguments
  asks88('Bash', ['git push origin $(git branch --show-current | tr -d x) --force', 'git push origin `echo x; true` --force'], FP88);
  asks88('Bash', ['git push origin $(git branch --show-current | head -1) main'], 'main');
  asks88(PS88, ['git push origin (git branch --show-current | Select-Object -First 1) --force', "git push origin $(git branch --show-current | Select-Object -First 1) --force", "git push origin $(git branch --show-current; '') --force"], FP88);
  for (const tool of ['Bash', PS88]) {
    asks88(tool, ['git clean $(echo x | cat) -f'], UT88);
    asks88(tool, ['git checkout main $(echo x | cat) a.js -f', 'git checkout main $(echo x | cat) -f'], LC88);
    asks88(tool, ['git push -uf origin feature', 'git push -fu origin feature', 'git push origin +feature', 'git push origin +HEAD:main', 'git push origin "+feature"'], FP88);
    table('allow', ['git push -u origin feature', 'git push origin feature; echo +x'], tool);
  }
  asks88('Bash', ['git clean `echo x | cat` -f'], UT88);
  // AC7: quoted and escaped spellings of safe options stay without a decision
  for (const tool of ['Bash', PS88]) {
    table('allow', [
      'git push --"force-with-lease" origin feature', 'git push origin fe"ature"', 'git clean -"n" src', 'git reset --"soft" HEAD~1', 'git branch -"d" x',
      'git stash p"op"', 'git checkout m"ain"', "git switch m'ain'",
    ], tool);
  }
  table('allow', ['git clean -\\n src', "git reset $'--soft' HEAD~1"]);
  // everyday git: push to a feature branch then tail, quoted commit messages naming dangerous options, escaped file names
  for (const tool of ['Bash', PS88]) {
    table('allow', [
      'git push origin feature; tail -f log', 'git push -u origin feature; tail -f log',
      'git commit -m "fix: drop -f from clean"', "git commit -m 'document git reset --hard'", 'git commit -m "git push --force is banned"',
      'git commit -am "git clean -f and --hard notes"', 'git commit -m "a -f b" && git push origin feature',
      'git checkout -b "new-branch"', 'git checkout "feature"',
      'git add "a b.txt" && git commit -m "x"', 'git log --oneline -n 5', 'git diff "a b.txt"',
    ], tool);
  }
  table('allow', ['git checkout fea\\ture', 'git add my\\ file.txt', 'git add a\\&b.txt']);
  table('allow', ['git checkout fea`ture', 'git add my` file.txt'], PS88);
  // AC8: forms that need a full shell parser stay without a decision (known limit: variables and numeric escapes)
  const knownLimit88 = (tool, cmds) => { for (const c of cmds) test(`#88 known limit ${tool} no decision: ${JSON.stringify(c)}`, () => assert.strictEqual(decisionOf(run(c, tool)), 'allow')); };
  // known limit
  knownLimit88('Bash', ['f=f; git clean -$f', "git reset $'\\x2d-hard'", "git clean $'\\055f'"]);
  knownLimit88(PS88, ["$f='f'; git clean -$f"]);
  // Whitelist argument end (round 4): a span with anything the shell may read differently reads to the line end, so these still ask.
  const MM88 = 'main/master';
  asks88('Bash', ['git push origin feature >| out --force', 'git push origin feature 2>| out --force', 'git push origin x\\ #y --force', 'git push origin x\\\t#y --force',
    'git push origin x #y --force', 'git push origin x\u000b#y --force', 'git push origin x\f#y --force'], FP88);
  asks88('Bash', ['git push origin feature >|out main', 'git push origin x\\ #y main', 'git push origin x #y main', 'git push origin x\u000b#y main', 'git push origin x\f#y main'], MM88);
  asks88(PS88, ['git push origin x` #y --force', 'git push --% origin x; --force', 'git push --% origin x #y --force', 'git push --% origin x & --force', 'git --% push origin x; --force',
    'git push origin ‘a;b’ --force', 'git push origin “a;b” --force', "git push origin ‘a'';b’ --force"], FP88);
  asks88(PS88, ['git push --% origin x; main', 'git push origin „a;b” main', 'git push origin x` #y main'], MM88);
  asks88('Bash', ['git clean src >| out -f', 'git clean src\\ #y -f', 'git clean src x #y -f'], UT88);
  asks88(PS88, ['git clean src --% x; -f', 'git clean src ‘a;b’ -f', 'git clean src` #y -f'], UT88);
  asks88('Bash', ['git checkout main src >| out -f', 'git checkout main src\\ #y -f'], LC88);
  asks88('Bash', ['git reset HEAD~1 >| out --hard', 'git reset HEAD~1\\ #y --hard'], 'reset');
  asks88(PS88, ['git reset HEAD~1 --% x; --hard', 'git reset HEAD~1 ‘a;b’ --hard'], 'reset');
  // Round 5: an odd quote on an earlier line (comment, heredoc body) must not shift the quote state; multi-line quoted arguments on non-plain lines.
  asks88('Bash', ['# say "hi\ngit push origin "a;b" --force', '# say "hi\ngit push origin feature -o "ci.skip; x" --force', "echo a #'\ngit push origin x '; ' --force",
    "git commit -F- <<EOF\nDon't\nEOF\ngit push origin x '| ' -f"], FP88);
  asks88(PS88, ['# say "hi\ngit push origin "a;b" --force', '# say "hi\ngit push origin feature -o "ci.skip; x" --force', "echo a #'\ngit push origin x '; ' --force"], FP88);
  asks88('Bash', ["# it's\ngit push origin 'a;b' main", "echo a #'\ngit push origin x '; ' main"], MM88);
  asks88(PS88, ["# it's\ngit push origin 'a;b' main", "echo a #'\ngit push origin x '; ' main"], MM88);
  asks88('Bash', ["echo a #'\ngit clean x '; ' -f"], UT88);
  for (const tool of ['Bash', PS88]) {
    asks88(tool, ['git clean $x "a\nb" -f', 'git clean é "a\nb" -f', "git clean src % 'a\nb' -f"], UT88);
    asks88(tool, ['git checkout main $x "a\nb" -f'], LC88);
    asks88(tool, ['git reset HEAD~1 $x "a\nb" --hard'], 'reset');
  }
  // Round 6: git inside a quoted string that a nested shell runs, after something that hides a quote char from the readings.
  const nb = `bash -c 'git push origin "'"a;b"'" --force x'`;
  const nbm = `sh -c 'git push origin "'"a;b"'" main x'`;
  const sub6 = `x="$(echo "'")"; `;
  const hd6 = "cat <<EOF\nit's\nEOF\n";
  asks88('Bash', ["# it's\n" + nb, "# it's\r\n" + nb, sub6 + nb, sub6 + 'cd y; ' + nb, hd6 + nb], FP88);
  asks88('Bash', ["# it's\n" + nbm, sub6 + nbm, hd6 + nbm], MM88);
  const ps1 = "powershell -c 'git push origin ''a;b'' --force x'";
  const ps2 = "iex 'git push origin ''a;b'' --force x'";
  const ps3 = "iex 'git push origin ''a;b'' main x'";
  const hs6 = "$x = @'\nit's\n'@\n";
  asks88(PS88, ["# it's\n" + ps1, "# it's\r\n" + ps1, "# it's\nInvoke-Expression 'git push origin ''a;b'' --force x'", "# it's\n" + ps2,
    "# it's\npwsh -Command 'git push origin ''a;b'' --force x'", hs6 + ps2, '$x = "$(echo "\'")"; ' + ps2, "iex ‘git push origin ''a;b'' --force x\n’"], FP88);
  asks88(PS88, ["# it's\n" + ps3, hs6 + ps3, '$x = "$(echo "\'")"; ' + ps3, "iex ‘git push origin ''a;b'' main x\n’"], MM88);
  for (const tool of ['Bash', PS88]) {
    table('allow', ['git commit -m "msg" && git push origin feature; tail -f log', 'git push origin feature; tail -f log'], tool);
    // a token on its own line after a non-plain push line is a separate command: part of the push exception
    table('allow', ['git push origin $x\n--force'], tool);
  }
  // Round 7: push's own arguments start on a later line than the git word (a quoted LF in a git option value), with a shifter on the push line.
  const tl7 = "\"$(echo \"'\")';\"";
  for (const tool of ['Bash', PS88]) {
    for (const nl of ['\n', '\r\n']) {
      asks88(tool, [`git -C 'a${nl}b' push origin ${tl7} --force y`, `git -c 'x=a${nl}b' push origin ${tl7} --force y`], FP88);
      asks88(tool, [`git -C 'a${nl}b' push origin ${tl7} main`, `git -c 'x=a${nl}b' push origin ${tl7} main`], MM88);
    }
  }
  const bt7 = "\"`echo \"'\"`';\"";
  asks88('Bash', [`git -C "a
b" push origin ${tl7} --force y`, `git -C 'a
b' push origin ${bt7} --force y`], FP88);
  asks88('Bash', [`git -c "x=a
b" push origin ${tl7} main`, `git -c 'x=a
b' push origin ${bt7} main`], MM88);
  // everyday lines stay without a decision
  for (const tool of ['Bash', PS88]) {
    table('allow', ['git checkout main; tail -f log', 'git clean -n; ls -F', 'git push origin feature; tail -f log', 'git reset HEAD~1; tail -f log', 'git restore --staged src; rm -f x',
      'git switch feature; grep -f pats x'], tool);
  }
  // known limit (no decision today and on BASE): Start-Process hands git its arguments as one string value. (PowerShell here-strings: `@"` ... `"@ --force` as push's own argument still asks.)
  knownLimit88(PS88, ["Start-Process git -ArgumentList 'push origin x --force'", "Start-Process git -ArgumentList 'push','origin','main'"]);
  // AC9: linear on hostile input
  for (const tool of ['Bash', PS88]) {
    timedRun('88 push x; repeated + tail -f y', rep88('git push x; ') + 'tail -f y', 'allow', tool);
    timedRun('88 reset -"q" repeated + --"hard"', rep88('git reset -"q" ') + '--"hard"', 'ask', tool, 'reset');
    timedRun('88 stash p"op" repeated', rep88('git stash p"op" '), 'allow', tool);
  }
  timedRun('88 clean x \\; repeated + -f', rep88('git clean x \\; ') + '-f', 'ask', 'Bash', UT88);
  timedRun('88 clean x <# n #> repeated + -f', rep88('git clean x <# n #> ') + '-f', 'ask', PS88, UT88);
}
