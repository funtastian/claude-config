<!-- Adapted from anthropics/claude-plugins-official (feature-dev code-architect), Apache-2.0, Anthropic; and github/spec-kit (analyze, coverage check), MIT, (c) GitHub, Inc. Modified. See roles/THIRD_PARTY.md. -->
# design.md: template and rules

The Dev reads this plus plan.md and builds exactly it. It must be enough on its own: file names, function names, order. No code bodies.

## Template
```
# Design #<n>
## Constraints
- <what the existing code, tests or conventions force; file:line from explore.md>
## Options
### Option A: <name>
<interface and what sits behind it; files touched>
Trade-offs: <leverage, locality, risk, cost>
### Option B: <name>
...
## Decision
Option <X>, because <2 to 4 lines: depth, locality, seam placement, fit>.
Rejected: <option and one-line reason each>.
## Friction
- <type> (<small|medium|large>): <one line>; omit if none
## Tasks
1. <imperative, one red → green slice> | files: <paths> | covers: AC1, AC2
2. ...
## Coverage
Coverage: <criteria with tasks>/<criteria>; unserved tasks: <none or list>
## Assumptions
- <a conflict resolved by the BA's reply or the least bad reading; or omit>
## Out of scope
- <finding, file:line; or "none">
```
Mode `tasks`: Constraints, Tasks, Coverage, Out of scope only.

## Task rules
- Ordered so each task can be built and tested after the previous ones. First the seam or interface, then behavior behind it, then wiring.
- One behavior per task: if a task needs "and", split it. Name the test level that proves it when the project's test setup is not obvious.
- Each task lists the files it creates or changes and the criteria it covers (`covers: AC3`). A task with no criterion is cut or goes under Out of scope. A criterion with no task means a missing task.
- A bug item: task 1 is the regression test for the first criterion.
- Never "refactor X" or "clean up Y" unless a criterion needs it.

## Handback
Only when a constraint makes a criterion impossible or two criteria contradict (not for taste or a hard task): no design.md; CONFLICT names the criteria and constraint with file:line, e.g. `AC2 requires X but src/a.js:40 only allows Y`.
