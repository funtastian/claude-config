# Third-party material

Role reference files adapt (trim and rewrite) parts of these projects. Each adapted file names its source in a comment on its first line. The license texts are in `licenses/`.

| Source | License | Used in |
|---|---|---|
| [mattpocock/skills](https://github.com/mattpocock/skills): tdd, diagnosing-bugs, code-review | MIT, (c) 2026 Matt Pocock (`licenses/mattpocock-skills.MIT.txt`) | `dev/ref/tdd.md`, `dev/ref/diagnosing-bugs.md`, `reviewer/ref/review.md` |
| [anthropics/claude-plugins-official](https://github.com/anthropics/claude-plugins-official): feature-dev code-reviewer | Apache-2.0, Anthropic (`licenses/anthropic-claude-plugins-official.Apache-2.0.txt`) | `reviewer/ref/review.md` (confidence scale). Modified: condensed and merged with other sources. |
| [obra/superpowers](https://github.com/obra/superpowers): verification-before-completion | MIT, (c) 2025 Jesse Vincent (`licenses/superpowers.MIT.txt`) | `reviewer/ref/review.md`, `sm/skills/sm/SKILL.md` (evidence rule) |
| [mattpocock/skills](https://github.com/mattpocock/skills): grilling, to-spec | MIT, (c) 2026 Matt Pocock (`licenses/mattpocock-skills.MIT.txt`) | `ba/ref/clarify.md`, `ba/ref/plan-template.md` |
| [github/spec-kit](https://github.com/github/spec-kit): clarify (ambiguity taxonomy, 5-question cap) | MIT, (c) GitHub, Inc. (`licenses/speckit.MIT.txt`) | `ba/ref/clarify.md` |
| [anthropics/claude-plugins-official](https://github.com/anthropics/claude-plugins-official): pr-review-toolkit pr-test-analyzer | Apache-2.0, Anthropic (`licenses/anthropic-claude-plugins-official.Apache-2.0.txt`) | `tester/ref/coverage.md`. Modified: condensed, criteria trace added. |
| [anthropics/claude-plugins-official](https://github.com/anthropics/claude-plugins-official): feature-dev code-architect, code-explorer | Apache-2.0, Anthropic (`licenses/anthropic-claude-plugins-official.Apache-2.0.txt`) | `architect/agent.md`, `architect/ref/seams.md`, `architect/ref/design.md`, `explorer/agent.md`. Modified: condensed, options and task coverage added. |
| [mattpocock/skills](https://github.com/mattpocock/skills): codebase-design (incl. design it twice) | MIT, (c) 2026 Matt Pocock (`licenses/mattpocock-skills.MIT.txt`) | `architect/ref/seams.md`, `architect/ref/design.md` |
| [github/spec-kit](https://github.com/github/spec-kit): analyze (criteria-to-tasks coverage check) | MIT, (c) GitHub, Inc. (`licenses/speckit.MIT.txt`) | `architect/ref/design.md` |
| [mattpocock/skills](https://github.com/mattpocock/skills): to-tickets (tracer-bullet slices, blocking edges, expand-contract), triage (bug intake, agent briefs, out-of-scope) | MIT, (c) 2026 Matt Pocock (`licenses/mattpocock-skills.MIT.txt`) | `po/ref/slice.md`, `po/ref/triage.md`, `sm/skills/sm/scripts/pr-triage.js` (state labels). Modified: condensed, adapted to gh REST and this harness's labels. |
| [cursor/plugins, pstack](https://github.com/cursor/plugins/tree/main/pstack): create-verification-skill, correct, eval playbook, shipping playbook | MIT, (c) 2026 Lauren Tan (`licenses/pstack.MIT.txt`) | `kitchen/skills/create-verification-skill/SKILL.md`, `kitchen/skills/correct/SKILL.md`, `kitchen/skills/eval-prompt/SKILL.md`; the idea of checking a review against the patch and the moved trunk in `sm/skills/sm/scripts/merge-gate.js`. Modified: condensed, rewritten for Claude Code and this harness, cost limits added. |
| [gastownhall/beads](https://github.com/gastownhall/beads): audit entry format (`interactions.jsonl`) | format only, no code or text copied | `tasting/skills/tasting/scripts/trace.js` |
