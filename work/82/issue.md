# #82 Guard: glob children of home, root and current folder, and loop deletes, still allowed

Found while working on #75 (Dev, out of scope). The guard's delete scan (`hooks/guard.js`) still allows these. Each one empties a root or home folder:
- **Glob children of home:** `rm -rf ~/*`, `rm -rf $HOME/*`, `Remove-Item -Recurse -Force ~/*`. These empty the whole home folder.
- **Glob children of the current folder:** `rm -rf ./*`. This empties the current folder, the same reach as `rm -rf .`, which is denied.
- **A loop over the root:** `for f in /*; do rm -rf "$f"; done`.
- **cmd del of a drive root:** `cmd /c del /s /q C:\*.*`.
- **`$env:SystemDrive` is not a target:** `Remove-Item -Recurse -Force $env:SystemDrive\`.

Done when:
- each form has a deny test row;
- subfolder globs such as `rm -rf build/*` and `rm -rf ~/tmp/*` stay allowed;
- no current allow row changes without a reason in the issue;
- the scan stays linear (500 KB timing).

