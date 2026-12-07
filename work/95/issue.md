# #95 BA writes acceptance criteria in EARS form with a verification table, Tester traces it

## Parent
#92: Roles: adopt six ideas from BMAD

## What to build
The BA writes atomic requirements as 'When <trigger>, the <system> shall <response>' plus a table of input, expected output and test. The Tester checks each table row has a test.

Files: roles/ba/agent.md, roles/ba/ref/plan-template.md, roles/tester/agent.md, roles/tester/ref/coverage.md (overlaps #1 in the BA files).

Done when: the plan template has the EARS form and the verification table, the Tester prompt traces its rows, and structure.test.js passes.

Lean rule: add no instruction that changes no behavior; if a step proves not worth it, record that decision here instead.
