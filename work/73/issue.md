# #73 Guard: delete scan over-blocks filtered find/xargs and unclean-text commands

Found while working on #72 (review round 1).

After #72, the guard's delete scan denies some everyday commands that were allowed before. They follow from two rules #72 accepted: A2 (a pipe or `find` carries the target to the delete) and "unclean text: any earlier target counts".

**Newly denied find and pipe forms** (`.` with a filter, not the whole folder):
- `find . -name __pycache__ -exec rm -rf {} +`
- `find . -name "*.bak" | xargs rm -rf`
- `grep -rl foo . | xargs rm -rf`
- PowerShell: `Get-ChildItem . -Recurse -Include *.tmp | Remove-Item -Recurse -Force`

**Newly denied unclean-text carry.** One `(`, `#`, `{}` or `$(` anywhere (even inside quotes), plus an earlier `.`:
- `tar -czf out.tgz . && rm -rf build # done`
- `git add . && git commit -m "wip (temp)" && rm -rf build`
- PowerShell: `Set-Location ${HOME}; Remove-Item -Recurse -Force .\obj`

**Known limit:** pipe carry ends at a `;` inside a loop body, so `find / -print | while read f; do rm -rf "$f"; done` is allowed.

Done when: each command above has a test row with the intended decision. The first seven are allowed. No row that #72 denies turns into an allow, unless the issue says why.


## Comments
Seen again while working on #72 (review round 2): two root causes behind the over-blocking.
- `isCleanText` marks text unclean when it has `(` or `#`, even inside quotes. That causes most of the unclean-text cases.
- The PowerShell scanner never treats a newline as a statement separator (`(c === '\n' && !ps)` in deleteDeny). So the pipe carry and the runs continue into the next statement: `Get-Item C:\ | Select-Object -First 5` followed by a newline and `Remove-Item -Recurse -Force .\build` is denied.
Also: the comment at guard.js:327 should name the two `pipeOpen` exceptions. #72 is merged, so this issue is unblocked.
