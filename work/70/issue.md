# #70 Guard delete rules: slow Remove-Item regex, cross-separator matches, PowerShell *> false positive

Found while working on #20 (review rounds 1–2).

Remaining gaps in the guard's delete rules (`hooks/guard.js`):

1. **Slow regex.** The old deny[1] regex (Remove-Item) takes about 14 s on about 480 KB of hostile input. The hook timeout is 15 s.
2. **Matches across separators.** deny[0] and deny[1] match across `;`, `&&` and `|`. Two false positives: `rm -rf build 2>/dev/null; ls ~` and `Remove-Item -Recurse -Force x; Get-ChildItem C:\`. This was already the case before #20.
3. **New false positive from #20.** In PowerShell, `*>` (redirect all streams) gets its `*` read as the `*` target. So `Remove-Item -Recurse -Force .\dist *>$null` is now denied. Fix: when `ps` is set, skip a `*` word that is directly followed by `>`.
4. **Missed alias.** PowerShell's `rd` and `rmdir` aliases of Remove-Item are not caught (PowerShell syntax with `-Recurse -Force` and a drive root). This was already missed before #20.
5. **Quoted examples blocked.** Text that quotes a root delete is denied, e.g. a heredoc issue body. The plan for #20 accepts this, but writing about the guard now needs a file tool.

Done when: each of items 1 to 4 has a test row with the intended decision, and deny[1] answers in under 2 s for 500 KB inputs.

