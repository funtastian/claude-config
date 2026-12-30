# Explore #124
Note: no shell tool here, so byte sizes are not measured by me; plan.md gives the base sizes.

## Entry points
- global rules (`global/CLAUDE.md:1`): loaded in every session; fetched by `cloud/setup.sh:15` into `~/.claude/CLAUDE.md`.
- SM skill (`roles/sm/skills/sm/SKILL.md:1`): frontmatter, argument `#<issue> | next | next unattended`.
- SM steps: 0 Preconditions (`SKILL.md:49`), 1a request in words (`:56`), 1 load (`:62`), 2 lane (`:65`), 3 run item (`:72`), 4 finish/merge gate (`:86`), 8 findings (`:94`), 9 report (`:100`), 10 release (`:103`), 11 epic retro (`:110`), 12 tasting (`:117`).
- Unattended section (`SKILL.md:25-41`): trigger and rule at `:26`, run file `:27`, park `:28`, foreground `:29`, cd rule `:30`, one item `:31`, BACKLOG EMPTY and summary template `:32-40`.

## Touched code
- `global/CLAUDE.md`: sections Context (`:3`), Model (`:11`), Worktrees (`:21`), Working together (`:28`), Roles (`:35`), GitHub repos (`:43`), Recommend setup (`:56`). Roles has the unattended bullet at `:40`.
- `SKILL.md`: header and no-sidework `:7-13`; GitHub REST `:15-23`; Unattended `:25-41`; Dispatch `:43-44`; Notes for tasting `:46-47`; steps as listed above. Test-visible lines: `:23` `<!-- roles -->`, `:52` next filter list, `:75` `approved`, `:97` `from-kitchen`, `:108` unattended release, `:118` tasting.
- `SKILL.md` size constraints: none in SKILL itself. Word-count test `roles/structure.test.js:390` (under 2700 words).
- Scripts read the skill dir (`conductor.js`, `next.js`) but not the prose; `cloud/doctor.sh:13-16` diffs `~/.claude/CLAUDE.md` against `global/CLAUDE.md`.
- No `roles/sm/skills/sm/ref/` directory exists yet.

## Patterns and conventions
- Reference text read on demand, by agents: `${CLAUDE_PLUGIN_ROOT}/ref/lean.md` (`roles/dev/agent.md:23`, `roles/reviewer/agent.md:24`), `${CLAUDE_PLUGIN_ROOT}/dev/ref/tdd.md` (`roles/dev/agent.md:21`), `roles/release/agent.md:16` ("Read it first").
- SM refers to its own files as `<this skill's base directory>/...` (`SKILL.md:51`, `:73`); to a sibling skill as `.../../../tasting/skills/tasting/SKILL.md` (`SKILL.md:118`).
- Ref files of some roles open with an attribution comment on line 1 (`roles/architect/ref/design.md`, `roles/po/ref/slice.md`), enforced for po and architect (`structure.test.js:120`, `:230`).
- Step headings are `## N. Title`; step 8 and 9 are cross-referenced by number (`SKILL.md:54`, `:118`, `:453`).
- Global rules: each rule is a bullet with bold lead-in (`global/CLAUDE.md:29-33`, `:57-62`).

## Reuse
- none found (for trimming: no existing shortening helper; the lean standard is a shared-file pattern, `roles/ref/lean.md`).

## Tests
- Runner and command: `node --test` from repo root (`.github/workflows/ci.yml:20`). Files: `*.test.js` next to code, plus `roles/structure.test.js` and `hooks/remove-replaced.test.js`.
- Global-rules assertions: `hooks/remove-replaced.test.js:39-73` (section split on `^## `; needs heading `## Roles`, Worktrees under 7 lines with no merge/remove, Model tiers, no `superpowers`, `mattpocock-skills` or `/goal`).
- SM assertions that read moved text: `roles/structure.test.js:131-146` (unattended trigger, `never ask...` rule, summary and promise), `:294-299` (section split on `## Unattended runs`, expects `run_in_background: false`, cd rules), `:287-292` (split on `## 10. Release`), `:450-453` (`## 11.` slice, expects "through step 8").
- Closest example: `roles/structure.test.js:294` (section-scoped SKILL check).

## Essential files
- `work/124/plan.md` and `work/124/issue.md`
- `global/CLAUDE.md`
- `roles/sm/skills/sm/SKILL.md`
- `roles/structure.test.js` (lines 131-146, 287-299, 390, 437-454)
- `hooks/remove-replaced.test.js` (lines 39-73)
- `roles/release/agent.md` and `roles/release/ref/release-gates.md` (existing on-demand ref pattern)
- `cloud/setup.sh` and `cloud/doctor.sh` (global file delivery)

## Out of scope
- `global/CLAUDE.md` and `SKILL.md` both state the GraphQL/REST rule and the unattended trigger; kept in both per plan assumption. No bug.
- `README.md:6` says the global file sits in a subfolder; not checked further (READMEs out of scope).
- PR #123 content not readable from this worktree (no git tool here); its changed lines are unknown.
