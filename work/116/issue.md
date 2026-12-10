# #116 Findings become issues mapped to milestones, not fixes along the way

﻿Owner's request (2026-12-10): "Rather than fixing every finding along the way, agents should create issues mapped to milestones (if possible)."

Context: roles already list out-of-scope findings and the SM files them (step 8), but without a milestone; and review/test findings inside the change still trigger fix rounds. Product repos have milestones (global CLAUDE.md), tooling repos don't.

Done when: findings that don't block the item's acceptance criteria become issues instead of fix rounds, and each filed issue gets the fitting open milestone when the repo has milestones.

