# Review #12
VERDICT: changes-requested
## Checks
- `node --test` (worktree root) → 69 tests, 68 pass, 0 fail, 1 skipped (pre-existing skip); includes the 3 new tests and the 12,000-character agent cap
- lint / build → none in this repo
## Spec
- AC1 budget table, lane blocks S/M/L with the named roles, budget and dispatch count per row → met (roles/README.md:14-35; test `README token budget`)
- AC2 dispatch counts match SM limits → met, checked by hand against SKILL.md: BA M 1-2 (line 71: at most two dispatches), BA L 1-3 (+ one revise, line 80), Explorer 1-2 (redo 2c only if scope changed), Architect 1-3 (handback once + coverage re-dispatch once, lines 80-81), Dev 1-3 (2 rounds + blocked re-dispatch), Tester/Reviewer 1-2 (2-round budget, lines 109, 120-121)
- AC3 budget >= highest native figure, basis named, no stand-in basis → met (Dev S/M 60K >= 51K, Reviewer S/M 50K >= 46K, BA 40K >= 40K, Tester 30K >= 23K, Architect 150K >= 143K, Dev L 100K >= 96K, Reviewer L 100K >= 94K; test checks basis words and no stand-in figures)
- AC4 README states task-notification source, `/usage` not available to subagents, rerun check → met (roles/README.md:9, 37; test)
- AC5 SM logs role, round, tokens after every dispatch → met (SKILL.md:39-40; test)
- AC6 over-budget line marked and role named in report → wrong outside this repo: the instruction points at `roles/README.md`, which only resolves when the SM runs inside claude-config (see Findings). Wording itself is present (SKILL.md:40, 141)
- AC7 Architect files smaller than at base → met (9432 → 8967 chars; test `architect files are smaller`)
- AC8 Architect inputs, modes, design.md sections, return lines unchanged → met (agent.md section list same order as base template; Return block untouched; handback re-run rule still in step 3; suite green)
- AC9 rerun after merge → deferred by plan to the user; not reviewable here
- Scope: no unrequested behavior added; no version bump is correct here because SKILL.md:125 makes the bump the SM's job at push time
## Findings
- [Important] roles/sm/skills/sm/SKILL.md:40 The SM is told to compare tokens with "the lane's table in `roles/README.md`". The SM runs in any repo with a GitHub remote (SKILL.md:3); there `roles/README.md` is a path in the target repo and does not exist, so the OVER BUDGET check (AC6) cannot be done as written outside claude-config. The skill already uses `<this skill's base directory>/...` for its own plugin files (lines 44-45) → reference the table relative to the skill, e.g. `` `<this skill's base directory>/../../../README.md` `` (the plugin's README, which ships in the cached plugin copy), and update the `roles/README.md` string in the `SM skill logs tokens` test accordingly. (confidence 85)
## Minor
- roles/README.md:11 "Measured native figures" lists "Explorer ~70K (stand-in, haiku, so not counted)": a stand-in inside the native list reads as a contradiction; move it next to the stand-in sentence on line 9.
- roles/README.md:17-18 Lane S bases cite lane M items (#15, #9); fine for the budget, but the basis then is not lane S data. Say "lane S and M" or list only #29-#31 for S.
- roles/README.md:35 Lane L Reviewer basis names no item for the 94K figure (AC3b asks for items and figures); add the item number.
- roles/structure.test.js:187-192 The fixed 9432-character ceiling becomes a permanent cap on the Architect files; any later legitimate addition over ~465 chars fails a test named for a one-time comparison. Consider stating it as a deliberate budget in the test name or comment.
- roles/README.md:7 "the Dev count includes one re-dispatch after `blocked` questions": SKILL.md:104 does not limit `blocked` re-dispatches to one, so Dev's max of 3 is an assumption rather than a limit the SM enforces.
## Out of scope
- roles/architect/agent.md:34 vs roles/architect/ref/design.md:21-27: the section order (Assumptions after Decision in agent.md, after Coverage in the template) disagreed already at base; this change preserved it as required by AC8.
