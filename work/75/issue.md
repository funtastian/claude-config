# #75 Guard: remaining missed deletes (dd line continuation, $HOME\, C:\*.*)

Found while working on #72 (review rounds 1–2). These are delete forms the guard (`hooks/guard.js`) still lets through. All of them were already missed before #72.

- `dd` wrapped with a backslash continuation: `dd if=/dev/zero bs=1M \` + newline + `of=/dev/sda`, and `sudo dd if=img.iso \` + newline + `  of=/dev/sdb bs=4M`.
- PowerShell home with a trailing backslash: `Remove-Item -Recurse -Force ${HOME}\` and `$HOME\`.
- `Remove-Item -Recurse -Force C:\*.*` (drive root with `*.*`).

Done when: each form has a deny test row, and no existing allow row changes.


## Comments
Seen again while working on #73: the pipe carry ends at the `;` inside a loop body. So `find / -print | while read f; do rm -rf "$f"; done` is allowed. Close this gap here too, with a deny row.

Seen again while working on #73 (review round 3). These forms were denied before #73 and are allowed after it. They are contrived, but each one wipes the current folder:
- **Match-everything regex patterns that still count as filters:** `grep -rlE '(foo)?' .`, `grep -rlE 'x{0,}' .`, `grep -rl '[a]*x*' .`, `grep -rl 'x*[ab]*' .`, each piped to `| xargs rm -rf`.
  - Fix: in regex mode, a pattern that contains `(` or `{` is not a filter, and a bracket class followed by `*` or `?` is not an atom.
- **A pattern attached to its option is not read as the pattern:**
  - forms: `grep -rl --regexp='' foo . | xargs rm -rf`, `grep -rl --regexp= foo .`, `grep -rl -e'' foo .`, `grep -rl -f pats .`, `grep -rl -e '' src .`;
  - fix: read attached values, and treat a pattern file (`-f`) as no filter. An empty quote right after `-e` is an empty pattern.
- **`stage.del` is set by any delete word in a stage,** e.g. `xargs dirname rm`, `-OutVariable del`. This needs a command-word model.
- **`$env:HOME` / `${env:HOME}` is not a target:** `Remove-Item -Recurse -Force $env:HOME` is allowed. This was already the case before #73. PowerShell 7 on Linux or macOS sets HOME.

Started (lane L).

