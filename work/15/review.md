# Review #15
VERDICT: approve
## Checks
- node --test hooks/ → 14 pass, 0 fail, 0 skipped (AC6 parity test ran, not skipped)
- bash -n cloud/setup.sh → ok
- JSON.parse(cloud/settings.json) → ok
- diff hooks/statusline.js vs ~/.claude/statusline.js (CR stripped) → identical
- git status --short → clean after the run
## Spec
- AC1 settings has command statusLine, script installed → met (cloud/settings.json statusLine `node "$HOME/.claude/statusline.js"`; setup.sh `fetch hooks/statusline.js "$C/statusline.js"`; tests "cloud settings wire..." and "setup installs the status line script when downloads succeed")
- AC2 dirty repo `Opus 5.5 | ctx 42% | claude-config | main*` → met (test, exact strictEqual)
- AC3 clean repo, no star → met (test, exact strictEqual)
- AC4 no model/ctx, non-git → `scratch` → met (test)
- AC5 empty / invalid JSON → exit 0, empty stderr → met (two tests; script wraps everything in try/catch, git stderr ignored)
- AC6 PC and cloud identical → met (parity test ran against ~/.claude/statusline.js; files are byte-identical apart from line endings)
- AC7 failed download → exit 0, "could not fetch hooks/statusline.js, continuing", rest installed → met (fake-curl test exits 22, the code curl -f returns on 404, so the missing-file case takes the same path)
- AC8/AC9 phone check and close-out → not reviewed here: manual user check after merge (per plan Assumptions)
- Out-of-scope list respected: no PC change, no doctor.sh change, no substitute feature → met
## Findings
- none
## Minor
- hooks/statusline.test.js:11,64,80 temp dirs (repos, fake HOME, fake bin) are never removed; add a cleanup if the test suite grows.
- hooks/statusline.js lives under hooks/ but is installed to ~/.claude/statusline.js, not ~/.claude/hooks/; consistent with the PC path, just worth knowing when reading setup.sh.
## Out of scope
- PC copy ~/.claude/statusline.js can drift from hooks/statusline.js (PC settings still point to the local copy); already noted in implement.md and test.md.
