# #81 Guard: delete stage marked by any delete word, not the command word

Found while working on #75 (BA scope). This comes from a #73 review finding.

The guard's delete scan (`hooks/guard.js`) marks a pipeline stage as the delete stage as soon as any word in it is a delete word. It doesn't check that the word is the command. So a stage that only transforms paths but mentions `rm` or `del` as an argument keeps the filtered `.` exemption. Both forms below were denied before #73, are allowed now, and wipe the current folder:
- `find . -name x | xargs dirname rm | xargs rm -rf`
- `Get-ChildItem . -Recurse -Include *.tmp | Select-Object -ExpandProperty Directory -OutVariable del | Remove-Item -Recurse -Force`

#75 adds them as known-limit rows. The fix needs a command-word model: a stage counts as a delete stage only when its command word (after prefixes such as `xargs`, `sudo` or `env`) is a delete command.

Done when: both forms are denied, the #73 and #75 allow rows stay allowed, and the scan stays linear (500 KB timing).


## Comments
Seen again while working on #82 (review round 4). Everything below belongs to the same command-word model, so it's in scope here:

- **Quoted `rm` runs never close (over-deny, already on BASE):** a quoted rm run is not bare, so it catches any later target in the same quoted stage. Examples:
  - `bash -c 'for f in build/*; do rm -rf "$f"; done; ls /'`
  - `bash -c 'for f in build/*; do rm -rf "$f"; ls ~; done'`
  - `bash -c '…; done; for g in /*; do echo "$g"; done'`
- **Piped `while` carry (over-deny, already on BASE):** `echo "for /" | bash -c 'while read x; do rm -rf build; done'` is denied, because the echoed `/` counts as a pipe target.
- **Gap:** on the PowerShell tool, quoted `wsl bash -c 'for f in /*; do rm -rf "$f"; done'` loops are not checked. The for-loop rule is Bash-only.

Fix them here only if the command-word model covers them. Otherwise, record each one as a known-limit row.
