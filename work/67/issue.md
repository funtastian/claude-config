# #67 Lean as a product-quality standard across the roles (UX, performance, memory, reuse, simplicity) with senior framing

Request (user, 2026-12-06): "are all the roles a "senior" version? how is my "lean" assumption handled, meaning, is this taking into account usability, frontend ux, performance, memory optimization, de-duplication of code etc? if not, mold it into the procedure"

**Today:**
- Seniority comes only from the model and effort (BA, Architect and Reviewer: opus, high; Dev, Tester, PO and Release: sonnet, medium). No role is framed as senior.
- "Lean" covers tokens only. Product-quality lean is mostly missing:
  - The BA asks about UX and performance only "where the issue touches them".
  - The Reviewer flags code duplicated inside the change, but not code that duplicates what already exists in the repo.
  - No role sets performance or memory budgets or measures them.
  - No role brings in frontend UX or `frontend-design`.
  - The Dev has no "smallest working diff" or reuse-first rule.

**Wanted:** a shared lean standard that each role applies at its own step:
- **BA:** criteria for UX states and performance/memory budgets where relevant.
- **Explorer and Architect:** find and reuse existing code; check performance and memory.
- **Dev:** smallest working diff, reuse before writing new code, no dead code.
- **Tester:** performance and UX checks where criteria exist.
- **Reviewer:** a lean axis covering duplication against the codebase, complexity, performance and memory, and UX.

Every role should be framed as a senior practitioner. Token cost must stay small: a short shared ref, not long prompts.

Done when: every role's agent file points to one shared lean standard (a ref file under 1,500 words); the BA, Architect, Dev, Tester and Reviewer each have a concrete lean step; and `node --test roles/` passes.

