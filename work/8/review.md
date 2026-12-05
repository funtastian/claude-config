# Review #8
VERDICT: changes-requested
## Checks
- `node --test roles/` (node v26.14.0) → 67 pass, 0 fail (includes 4 backlog, 6 scan, 5 new structure tests)
- `node --test hooks/` → 14 tests, 13 pass, 0 fail (1 skipped; hooks are not touched by this change)
- `node roles/po/scripts/scan.js .` on this worktree → exit 1, 2 findings, both `password assignment`: `roles/po/scripts/scan.test.js:21` (`password = hunter2xyz` test literal) and `work/8/plan.md:16` (prose). No token-shaped literal (ghp_, AKIA, sk-, PEM header) anywhere in the repo; the tests build those at runtime.
- Probe: `findSecrets` on realistic lines (strings built at runtime) → no match for `OPENAI_API_KEY=sk-proj-…`, `DB_PASSWORD=hunter2xyz`, `db_password: hunter2xyz`, `client_secret = "abcdefgh123"`, `"password": "hunter2xyz"`. Match for `password = …`, `export API_KEY=…`, `apiKey: "…"`.
- Probe: a scratch repo with an AWS key committed in commit 1 and `git rm`'d in commit 2 → `scan.js .` exit 0, no output; `git log --all -p | grep -c AKIA` → 2 (the key is in the history that bootstrap step 4 pushes).
- No lint or build in this project.

## Spec
- Issue: PO role, Matt Pocock to-tickets slicing and triage adapted to gh, ready checklist before `ready` → met (`roles/po/agent.md` modes, `po/ref/slice.md`, `po/ref/triage.md`, `po/ref/ready.md`; REST-only rule at agent.md:13)
- Issue: bootstrap a private repo, secret and >50 MB scan first, stop and ask on findings → partial: order and stop rule are right (agent.md:34-38, SM SKILL.md:40), but the scan does not see what gets pushed (git history) and misses common secret shapes; see Findings 1 and 2.
- Issue: BACKLOG.md items become issues, then BACKLOG.md is deleted → met (agent.md:40, delete only after every issue was created)
- Issue: `omitClaudeMd: true` → met (agent.md:7, structure.test.js)
- AC1 plugin lists `./po/agent.md`, structure test checks model and omitClaudeMd, tests pass → met
- AC2 51 MB file + ghp_ token listed, exit 1; clean folder silent, exit 0; gitignored files not scanned → met (scan.test.js, run above)
- AC3 backlog.js: two open items, continuation in body, checked item skipped → met (backlog.test.js)
- AC4 agent: three modes, ready checklist, bootstrap order with stop-on-findings, exact return block → met (agent.md:19-51)
- AC5 SM step 0 dispatches bootstrap; step 1a routes epics to slice and bug reports to triage → met as written, but the epic route is unreachable for issue numbers; see Finding 3.
- AC6 live bootstrap and slice → n/a here (SM's check after merge)
- No version bump, `lane: S` untouched → as instructed. No scope creep found.

## Findings
- [Important] roles/po/scripts/scan.js:91 + roles/po/agent.md:35-38 Bootstrap pushes the whole history of an existing local repo, but the scan only reads the current working tree (`git ls-files`). A secret or a 50-100 MB file that was committed and later removed is pushed without a finding (reproduced above: exit 0, key still in history). This breaks "never push when the scan finds anything" for any local-only project that already has commits. → In bootstrap, when the repo has commits, also scan every blob reachable from the branch to be pushed: e.g. a `scan.js --history <ref>` that walks `git rev-list --objects <ref>` with `git cat-file --batch-check` for sizes and `git cat-file -p` for blobs up to 5 MB through `findSecrets`, reporting `<path>@<short sha>`; agent step 2 runs it. Add a test with a committed-then-removed token. (confidence 85)
- [Important] roles/po/scripts/scan.js:68,70 The plan's secret kinds `sk-` keys and "`password=`-style assignments" miss common real shapes. (a) `\bsk-[A-Za-z0-9]{20,}` stops at the first `-`, so current OpenAI keys (`sk-proj-…`, `sk-svcacct-…`) are not found. (b) `\b(?:password|…|api[_-]?key)` needs a word boundary before the keyword, and `_` is a word character, so `DB_PASSWORD=…`, `db_password: …`, `client_secret = "…"`, `OPENAI_API_KEY=…` are not found; JSON/YAML `"password": "…"` fails because the quote sits between keyword and `:`. Outside `.env` files these reach a pushed repo silently. → (a) allow `[A-Za-z0-9_-]` after `sk-` (keep the 20-char minimum). (b) replace the leading `\b` with `(?<![A-Za-z0-9])` or `(?:^|[^A-Za-z0-9])`, add `client[_-]?secret|token` if wanted, and allow an optional closing quote: `(?:password|passwd|secret|api[_-]?key)["']?\s*[=:]`. Add one unit case for each shape above (built at runtime like the others). (confidence 90)
- [Important] roles/sm/skills/sm/SKILL.md:48 The epic route sits in step 1a, which only handles requests in words. An issue number (or `next` cannot return epics, fine) labelled `epic` goes straight to step 1 "Load the issue" and step 2 "Pick the lane", so it is never sliced; and for a words request bigger than lane L, "REPO and the number" has no number because nothing was filed yet, while PO slice mode starts by reading the parent issue (agent.md:26). AC6's live slice check depends on this path. → Step 1: "labelled `epic` → dispatch `roles:po` `MODE: slice` with the number, report the new issues, stop." Step 1a: "clearly bigger than lane L → file it as the parent (label `epic`, no `ready`), then dispatch `MODE: slice` with that number." Extend the structure test to assert the step-1 line. (confidence 80)

## Minor
- roles/po/agent.md:37 "Check the response says `"private": true` before going on" does not say what to do otherwise (422 name already taken, error, or not private). Spell it out: anything else → `STATUS: blocked` with the response under FINDINGS; never push, never fall back to an existing repo of that name (it may be public).
- roles/po/scripts/scan.test.js:21 The literal `password = hunter2xyz` makes the repo's own scanner flag this file; build it by concatenation like the tokens so `scan.js` on claude-config is clean.
- roles/po/scripts/scan.test.js No unit case for `sk-ant-` or `github_pat_`, two of the listed kinds.
- roles/po/scripts/scan.js:61,117 Text files between 5 and 50 MB are neither flagged nor content-scanned, so a secret in a large SQL dump or log passes silently; consider a finding like "text over 5 MB not scanned".
- roles/po/ref/triage.md "Rejected requests ... is closed" reads as an instruction to close, while agent.md:14 says the PO never closes an issue; the last sentence reconciles it, but leading with "recommend closing (the PO does not close)" removes the ambiguity.

## Out of scope
- none
