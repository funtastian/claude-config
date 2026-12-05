# Review #4
VERDICT: approve
## Checks
- `cd roles/sm/skills/sm/scripts && node --test` → 20 tests, 20 pass, 0 fail (fake gh runner, no network)
- `node -e "JSON.parse(plugin.json)"` → valid JSON, version 0.4.0
- Ad-hoc mixed set via `pickNext` (story prio:1, bug no-sev, bug sev:2 prio:3, bug sev:2 prio:2, bug sev:1 blocked, bug sev:1 blocked by open #2, PR bug sev:1) → `#4 bug sev:2 prio:2 — t4` (correct)
- `gh --version` → 2.106.1 (`--paginate --slurp` needs >= 2.48, so it is supported). SM's real read-only run of next.js printed a valid line.
- No lint or build step in this repo (no package.json). Worktree clean (`git status --short` empty).
## Spec
- AC1 ordering bugs > sev > prio (missing = 3) > oldest, output `#<n> <type> <sev/prio> — <title>` → met (next.js:24-49; next.test.js:15-44, 75-78; ad-hoc mixed set above)
- AC2 skip `blocked` / `needs-you` / `in-progress` → met (next.js:6, 28; next.test.js:46-51)
- AC3 `Blocked by #a, #b`: skipped while any is open, eligible when all closed → met (next.js:16-29; next.test.js:53-64)
- AC4 pull requests never picked → met (next.js:25, 27; next.test.js:66-69)
- AC5 empty prints exactly `BACKLOG EMPTY`, exit 0 → met (next.js:59, 66; next.test.js:80-83)
- AC6 labels.js creates exactly the missing labels, leaves existing ones alone, second run creates nothing → met (labels.js:22-38; labels.test.js:128-139)
- AC7 `/roles:sm next` runs next.js and continues or stops on `BACKLOG EMPTY`; labels.js runs before touching labels → met (SKILL.md:4, 27-28; step 1a filing comes after the preconditions)
- AC8 gh api REST only, no dependencies, `node --test` without network with injected gh → met (only `node:child_process`; `run(argv, gh)` injection; tests use fakes)
- Issue: no-sidework filing with duplicate check, status labels, phase comments → met (already in SKILL.md steps 59, 72, 83, 89, 96-98; plan marks it as pre-existing, no change required)
- Plugin version bump to 0.4.0 → met
- Nothing unrequested added.
## Findings
- none
## Minor
- roles/sm/skills/sm/scripts/next.js:9 Label names are matched case-sensitively (`Bug` is not treated as a bug), while labels.js:23 matches case-insensitively, so a repo with a pre-existing `Bug` label gets no `bug` label and its bugs rank as non-bugs. Lowercasing in `names()` would align the two.
- roles/sm/skills/sm/scripts/next.js:19 Every `#n` on a line that contains "blocked by" counts as a blocker, so `Blocked by #3. See #11` also blocks on #11, and a cross-repo `owner/repo#3` is read as local #3. Rare with the house issue format.
- roles/sm/skills/sm/scripts/labels.test.js:134 "a second run creates nothing" is simulated with a fake that already holds all labels, not by re-running against the state the first run left. It is acceptable because missingLabels is pure.
## Out of scope
- none
