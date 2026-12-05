# Plan #8: PO role (slicing, triage, private repo bootstrap, BACKLOG.md migration)

Written by the SM (bridge). Approved by the user in chat on 2026-12-05 ("finish up the entire backlog … merging is approved"); open questions answered with the epic #1 design and the standing permission there (the SM may create private repos after a secret and large-file scan).

## Goal
A PO role that owns the backlog: it slices epics into ready, linked issues, turns bug reports into good bug issues, and bootstraps a project that has no GitHub repo (private repo, push, BACKLOG.md items → issues, BACKLOG.md deleted).

## Decisions
1. **Agent:** `roles/po/agent.md`, sonnet, effort medium, tools Read, Grep, Glob, Bash, Write, `omitClaudeMd: true`. GitHub through `gh api` REST only (cloud blocks GraphQL).
2. **Modes** (SM passes MODE):
   - `slice`: an epic or too-big story → 2–8 vertical slices (each one demoable end to end; Matt Pocock to-tickets), created as issues with `Blocked by #n` lines where order matters, a checklist of the children appended to the epic's body, and the `epic` label on the parent.
   - `triage`: a bug report in words → one bug issue with repro steps, expected, actual, `sev:<1-3>` (Matt Pocock triage; sev:1 = data loss/security/blocked work, 2 = broken feature with workaround, 3 = cosmetic).
   - `bootstrap`: the folder has no usable GitHub remote → scan, create a private repo, push, migrate BACKLOG.md.
3. **Ready checklist** (BMAD-style) before any issue gets `ready`: outcome in one sentence; a testable `Done when:`; small enough for lane M or less (else slice); dependencies as `Blocked by #n`; type + prio (+ sev for bugs) labels. Issues that fail it get no `ready` label and the reason in a comment.
4. **Scripts with tests** (node, no dependencies, `node --test`), in `roles/po/scripts/`:
   - `scan.js <dir>`: lists files > 50 MB and likely secrets (private key headers, `ghp_`/`github_pat_`, `sk-`/`sk-ant-`, AWS `AKIA…`, `.env` files that are not gitignored, `password=`-style assignments with a literal value) with file:line; respects `.gitignore` via `git ls-files --others --exclude-standard` + tracked files; exits 1 when it finds anything. Pure matching function exported and unit-tested.
   - `backlog.js <BACKLOG.md>`: parses open `- [ ]` / `* [ ]` items (with indented continuation lines as the body) into JSON `[{title, body}]`; checked items are skipped. Pure, unit-tested.
5. **Bootstrap flow** (in the agent file): `git init` if needed → scan (any finding → `STATUS: blocked` with the findings; the SM asks the user) → `gh api user/repos -f name=<folder> -F private=true` → add `origin`, push the default branch → run `labels.js` → create one issue per BACKLOG.md item (label `chore` or `story`, `prio:2`, `ready` only if it passes the checklist) → delete BACKLOG.md, commit `chore: migrate BACKLOG.md to issues`, push. Never makes a repo public, never pushes if the scan found anything.
6. **SM skill:** step 0 dispatches the PO in `bootstrap` mode instead of stopping when `gh api repos/R` fails or there is no origin; step 1a hands a request that is clearly bigger than lane L, or an issue labelled `epic`, to the PO in `slice` mode, and a bug report in words to `triage` mode. The SM still files simple requests itself.
7. **Sources:** `C:/Users/KONTRA~1/AppData/Local/Temp/claude/s/871095604389/scratchpad/src/mp/engineering_to-tickets_SKILL.md`, `…_triage_SKILL.md`, `…_triage_AGENT-BRIEF.md`, `…_triage_OUT-OF-SCOPE.md` (MIT, Matt Pocock, license already in roles/licenses). BMAD ready checklist: written new (no copied text). Ref files under `roles/po/ref/`, each well under 1,500 words.

## Acceptance criteria
- **AC1** Given plugin.json, then it lists `./po/agent.md`, and `node --test roles/` passes (structure test checks `model: sonnet`, `omitClaudeMd: true`).
- **AC2** Given a folder with a 51 MB file and a file containing `ghp_` followed by 36 alphanumerics, when `scan.js` runs, then it lists both with paths and exits 1; given a clean folder, it prints nothing and exits 0; gitignored files are not scanned.
- **AC3** Given a BACKLOG.md with two open items (one with an indented continuation line) and one checked item, when `backlog.js` runs, then it prints JSON with exactly the two open items, the continuation in the body.
- **AC4** Given the agent file, then it defines the three modes, the ready checklist, the bootstrap order with the stop-on-findings rule, and an exact return block: `STATUS: done | blocked`, `MODE`, `CREATED: <issue numbers or repo>`, `NOT READY: <numbers with reason, or none>`, `FINDINGS: <scan findings or none>`.
- **AC5** Given the SM skill, then step 0 dispatches PO bootstrap when there is no repo, and step 1a routes epics to `slice` and bug reports to `triage`.
- **AC6** (behavioral, SM after merge) A local-only test project with a BACKLOG.md is bootstrapped to a new private repo with its items as issues and BACKLOG.md deleted; and an epic there is sliced into linked issues.

## Out of scope
Release (#11), unattended loop (#9). Plugin version bump (SM does it at ship).
