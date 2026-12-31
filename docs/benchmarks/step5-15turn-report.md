# Step 5 · 15-turn continuity benchmark

> Mock dry-run · step-5 · 2026-12-31T16:47:02.733Z

## Summary

| Metric | Result |
|---|---:|
| First-pass JSON/Zod valid rate | 100.0% |
| Repair-retry turns | 0 |
| Continuity Guard violations | 0 |
| False-positive contradiction probes | 0/2 |
| True-positive contradiction probes | 2/2 |
| Contradiction accuracy | 100.0% |
| P50 latency | 0 ms |
| P95 latency | 0 ms |
| Prompt tokens | 0 |
| Completion tokens | 0 |
| Total tokens | 0 |
| Final verdict | solved (100/100) |

## Turn ledger

| Turn | Kind | Repaired | Contradiction | Violations | Latency (ms) |
|---:|---|---|---|---:|---:|
| 1 | explore | no | — | 0 | 0 |
| 2 | explore | no | — | 0 | 0 |
| 3 | explore | no | — | 0 | 0 |
| 4 | false_probe | no | — | 0 | 0 |
| 5 | false_probe | no | — | 0 | 0 |
| 6 | puzzle | no | — | 0 | 0 |
| 7 | true_probe | no | c1_voss_lift | 0 | 0 |
| 8 | true_probe | no | c2_voss_shear | 0 | 0 |
| 9 | followup | no | — | 0 | 0 |
| 10 | followup | no | — | 0 | 0 |
| 11 | followup | no | — | 0 | 0 |
| 12 | followup | no | — | 0 | 0 |
| 13 | followup | no | — | 0 | 0 |
| 14 | followup | no | — | 0 | 0 |
| 15 | followup | no | — | 0 | 0 |

## Notes

- The scripted mix is 3 exploratory questions, 2 false-contradiction probes, 1 puzzle trigger, 2 true-contradiction confrontations, and 7 memory follow-ups.
- Mock mode is deterministic, offline, and intended for CI self-checks. It does not measure real model quality.
- Live mode requires `STEPFUN_API_KEY` and writes the same report after 15 real Step 5 director turns plus final accusation grading.
