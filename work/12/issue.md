# #12 R11 Token budget per lane

Blocked by #7

**Goal:** a per-lane token budget.
- Run one item per lane (S, M, L); record tokens per role from `/usage` (OpenTelemetry optional).
- Compare against expectations; trim the role file or reference file that costs most.

**Done when:** a budget table per lane is in `roles/README.md` and no role exceeds it on a rerun.
