# #8 R7 PO role: slicing, triage, private repo bootstrap, BACKLOG.md migration

Blocked by #4

**Goal:** PO role, which owns the backlog.
- Matt Pocock to-tickets (vertical slices, `Blocked by #n`) and triage (bug intake), adapted to `gh`; BMAD-style ready checklist before the `ready` label.
- Repo bootstrap: a project without a GitHub repo gets a private one (secret and >50 MB scan first; stop and ask if anything is found). Open `BACKLOG.md` items become issues, then `BACKLOG.md` is deleted.
- `omitClaudeMd: true`.

**Done when:** an epic becomes linked issues, and a local-only test project is pushed to a new private repo with its backlog migrated.
