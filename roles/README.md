# roles plugin

See the repo README for what the roles are and how to start the SM. This file holds the token budget.

## Token budget per lane

A budget is tokens per dispatch, rounded up to the next 10K. Dispatches per item are a minimum and a maximum, taken from the round and re-dispatch limits in the SM skill (the Dev maximum of 3 assumes one re-dispatch after `blocked` questions; the skill sets no limit on those). Lane XS has no dispatches, so no budget.

Where the figures come from: the SM reads each dispatch's token count from the harness's task notification and `conductor.js` writes it to status.md (role, round, tokens). `/usage` is not available to subagents. Only native plugin agents count as a role's cost; general-purpose stand-ins (65-95K, lane L's BA 98K, and the Explorer's ~70K on haiku) are not a basis. Over-budget dispatches are only flagged (`OVER BUDGET` in the log and the SM's report), never stopped.

Measured native figures: Dev 23-51K (one lane L Dev 96K), Reviewer 29-46K (one security-heavy review 94K), BA 23-40K, Tester 23K, Architect 143K (lane L), Explorer none. Items: S #29, #30, #31; M #15, #9 (4 review rounds, from before the 2-round limit); L #18.

### Lane S
| Role | Budget | Dispatches | Basis |
|---|---|---|---|
| Dev | 60K | 1-3 | native 23-51K (lane S and M: #29, #30, #31, #15) |
| Reviewer | 50K | 1-2 | native 29-46K (lane S and M: #29, #30, #31, #15, #9) |

### Lane M
| Role | Budget | Dispatches | Basis |
|---|---|---|---|
| BA | 40K | 1-2 (second only if the user objects) | native 23-40K (#15) |
| Dev | 60K | 1-3 | native 23-51K (#15) |
| Tester | 30K | 1-2 | native 23K (#15) |
| Reviewer | 50K | 1-2 | native 29-46K (#15, #9) |

### Lane T
| Role | Budget | Dispatches | Basis |
|---|---|---|---|
| BA | 80K | 1-2 (second only if the user objects) | estimate from #124 (lane L, a large rule set): BA 71K |
| Dev | 80K | 1-3 | estimate from #124: Dev 78K |
| Reviewer | 70K | 1-2 | estimate from #124: Reviewer 64K |

### Lane L
| Role | Budget | Dispatches | Basis |
|---|---|---|---|
| BA | 40K | 1-3 (objection, one conflict revise) | estimate from lane M BA (40K) |
| Explorer | 60K | 1-2 (second only if a revise changes scope) | estimate, no native figure yet |
| Architect | 150K | 1-3 (handback, coverage re-dispatch) | native 143K (#18) |
| Dev | 100K | 1-3 | native 96K (#18) |
| Tester | 30K | 1-2 | estimate from lane M Tester (23K) |
| Reviewer | 100K | 1-2 | native security-heavy review 94K (#18); allows for security items, which go to lane L |

### Tasting
Not part of an item: `/roles:tasting` runs these. Fixes and prompt tests together stay under 10% of all tokens; `tasting.js rank` works out what is left and pauses when it is too little.

| Role | Budget | Dispatches | Basis |
|---|---|---|---|
| Taster | 25K | 1 per item, at most 10 per run | native 24K (2 lane L items; was 48K when it read twice as much and thought at full effort) |
| Sous-chef | what `rank` allows | 1 per fix | native 43K (1 made-up case) |

Rerun check: the next item of each lane (S, M, T, L) after this table is merged must have every role dispatch logged and none over budget. If one is over, file a new issue (trim or re-budget) rather than reopening the budget item. Estimates are corrected by the first native figures.
