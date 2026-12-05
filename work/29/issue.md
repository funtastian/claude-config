# #29 next.js picks epics such as #1

`/roles:sm next` would pick the epic #1 once no bugs are left: it is a `story` with `prio:1` and no `blocked` label. Epics are trackers, not work items.

**Done when:** epics are never picked (e.g. an `epic` label that `next.js` skips and `labels.js` creates), and #1 carries it.

Found while working on #4.

