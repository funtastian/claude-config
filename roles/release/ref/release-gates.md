# Release gates

Stages, in order: `dev`, `staging`, `prod`. Only the stages the project has exist.

| Stage | Gate (cumulative) |
|---|---|
| dev | tests pass |
| staging | all dev checks + build succeeds + smoke check defined for staging |
| prod | all staging checks + staging verified in this release (deploy.md run log shows staging deployed and smoke ok) + rollback written in deploy.md + clean tree on the merged default branch |

## Rules
- Each later gate includes every check of the earlier ones and adds its own. A gate is never weaker than the one before it.
- A missing earlier stage's checks still apply, except checks that need that stage deployed (such as "staging verified"). Each of those becomes an override that needs the user's stated reason, recorded in deploy.md.
- Clean tree: `git status --porcelain` shows nothing except this release's `work/<n>/deploy.md` and `work/<n>/release-notes.md`, and HEAD equals the remote default branch.
- Re-check the gate right before running the stage, not only at prepare time.
- An override (skipping a check) needs the user's stated reason, recorded in deploy.md next to the check. The role never overrides on its own.
- A stage runs only with the user's explicit yes for that stage. A yes for one stage is not a yes for the next.

## Release notes format
User-facing, grouped `Added`, `Changed`, `Fixed`. One line per item, plain words, what the user can now do or no longer suffers. Source: commits since the last tag or deploy. Omit empty groups.
