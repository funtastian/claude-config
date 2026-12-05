# Implement #31
## Summary
SessionStart hook now warns when a plugin from a directory marketplace is cached at a different version than the repo's plugin.json. Added SM version-bump rule, bumped roles to 0.4.1, corrected README PC install line.
## Behaviors
- older cached version → warning line → "older installed version gives the update warning"
- same version → nothing → "same version gives nothing"
- github marketplace → nothing → "github marketplace gives nothing"
- missing/malformed files → nothing → "missing or malformed input gives nothing"
## Verification
node --test hooks/ → 4 passed, 0 failed; live hook run silent (installed 0.4.0 == main repo 0.4.0)
## Deviations
none
## Out of scope
- none
