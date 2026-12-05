<!-- Adapted from anthropics/claude-plugins-official (feature-dev code-architect), Apache-2.0, Anthropic; mattpocock/skills (engineering/domain-modeling glossary format), MIT, (c) 2026 Matt Pocock; and github/spec-kit (analyze, coverage check), MIT, (c) GitHub, Inc. Modified. See roles/THIRD_PARTY.md. -->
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
## Terms
<only if the work introduces domain words; omit otherwise>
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
Mode `tasks`: write Constraints, Tasks, Coverage and Out of scope only.

## Task rules
- Ordered so each task can be built and tested after the previous ones. First the seam or interface, then behavior behind it, then wiring.
- One behavior per task: if a task needs "and", split it. Name the test level that proves it when the project's test setup is not obvious.
- Each task lists the files it creates or changes and the criteria it covers (`covers: AC3`). A task with no criterion is cut or goes under Out of scope. A criterion with no task means a missing task.
- A bug item: task 1 is the regression test for the first criterion.
- Never "refactor X" or "clean up Y" unless a criterion needs it.

## Coverage check
Before writing the Coverage line, build the table in your head: criteria down, tasks across. Every row has at least one mark, every column has at least one mark. Report counts: `Coverage: 4/4; unserved tasks: none`. Ambiguity or conflict you cannot resolve is a handback, not a gap you paper over.

## Handback to the BA
Hand back only when a constraint makes a criterion impossible or two criteria contradict. Not for taste, not for a harder-than-expected task. Write NO design.md. In CONFLICT name the criteria and the constraint with file:line, e.g. `AC2 requires X but src/a.js:40 only allows Y`. One handback per item: when ANSWERS carries the BA's reply to your conflict, you design with it.

## Terms (candidates for CONTEXT.md)
Only words specific to this project's domain, not general programming terms. Format, one per term, opinionated:
```
**Order**: <one or two sentences: what it is>
_Avoid_: Purchase, transaction
```
Bold other terms inside a definition. These are candidates; you do not edit CONTEXT.md.
