# #52 PO bootstrap in unattended runs leaves an empty repo (first push to main needs the user)

**Seen in the #8 live test (2026-12-05).** In an unattended run, PO bootstrap created the private repo but could not push. The guard asks before a push to main, and headless runs have nobody to ask. The run left an empty GitHub repo and no `origin` remote.

**Change:** in bootstrap, when the SM runs unattended, the PO stops before creating the repo and returns `STATUS: blocked` with the reason "first push needs the user's yes". The SM labels it `needs-you`. In interactive runs nothing changes: the guard asks, the user says yes, and the push goes through. Also add `origin` in its own command, before the push, so a refused push still leaves the remote set.

**Done when:** the PO agent file contains the unattended stop rule and the separate remote step, and the structure test asserts both.

Found while working on #8.

