<!-- Adapted from mattpocock/skills (engineering/codebase-design, incl. DESIGN-IT-TWICE), MIT, (c) 2026 Matt Pocock, and anthropics/claude-plugins-official (feature-dev code-architect), Apache-2.0, Anthropic. Modified. See roles/THIRD_PARTY.md. -->
# Designing options: deep modules, seams, design it twice

Your first idea is unlikely to be the best. Write two or three approaches that differ in shape, not in detail, then choose.

## Vocabulary (use these words, not "component", "service", "API", "boundary")
- **Module**: anything with an interface and an implementation: a function, a file, a package.
- **Interface**: everything a caller must know: signature, but also invariants, ordering, error modes, required config.
- **Depth**: behavior per unit of interface. **Deep** = a lot of behavior behind a small interface. **Shallow** = the interface is nearly as complex as the implementation. Prefer deep.
- **Seam**: the place where a module's interface lives; where behavior can change without editing there. Where it goes is its own decision.
- **Adapter**: a concrete thing that satisfies an interface at a seam.
- **Leverage**: what callers get from depth. **Locality**: change, bugs and knowledge concentrate in one place.

## Generate options
Give each option a different driving constraint:
1. **Smallest interface:** 1 to 3 entry points, maximum leverage each.
2. **Most flexible:** many use cases, easy to extend.
3. **Easiest for the most common caller:** the default case is trivial.
Use two options when only two are really different; never pad to three. Each option states: the interface (what callers see, including invariants and error modes), what sits behind it, the files it touches, and where leverage is high or thin.

## Judge options
- **Deletion test:** imagine deleting the module. If the complexity vanishes, it was a pass-through; if it reappears in N callers, it earns its keep.
- **The interface is the test surface.** If a test has to reach past the interface, the module has the wrong shape.
- **One adapter is a hypothetical seam, two adapters a real one.** Add a seam only where something actually varies.
- **Testable by design:** accept dependencies instead of creating them; return results instead of mutating.
- **Fit:** reuse the patterns, names and layout in explore.md. A new pattern needs a reason a reader can check.
- Compare in prose on depth, locality, seam placement and fit, then pick one. If a hybrid is clearly stronger, say which parts come from where. Be opinionated: the Dev needs one decision, not a menu.

## Rejected framings
Depth as a ratio of implementation lines to interface lines (it rewards padding). "Interface" as only the type signature. "Boundary" (overloaded; say seam or interface).
