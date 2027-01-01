# Step 5 · multi-case continuity benchmark

> Mock dry-run · step-5 · 2027-01-01T20:47:11.168Z

## Summary

| Metric | Result |
|---|---:|
| First-pass JSON/Zod valid rate | 100.0% |
| Repair-retry turns | 0 |
| Continuity Guard violations | 0 |
| False-positive contradiction probes | 0/6 |
| True-positive contradiction probes | 6/6 |
| Contradiction accuracy | 100.0% |
| P50 latency | 0 ms |
| P95 latency | 0 ms |
| Prompt tokens | 0 |
| Completion tokens | 0 |
| Total tokens | 0 |
| KV cache hit rate | 0.0% |
| Cached tokens | 0 |
| Reasoning tokens | 0 |
| Final verdict | solved (100/100) |

## Case results

| Case | First-pass | Guard violations | Contradiction accuracy | P50 | Tokens | Verdict |
|---|---:|---:|---:|---:|---:|---|
| The Last Signal on Deck 4 | 100.0% | 0 | 100.0% | 0 ms | 0 | solved (100/100) |
| The Velvet Auction | 100.0% | 0 | 100.0% | 0 ms | 0 | solved (100/100) |
| Midnight on the Orient Sleeper | 100.0% | 0 | 100.0% | 0 ms | 0 | solved (100/100) |

## Episode Forge

| Metric | Result |
|---|---:|
| Compilation valid | yes |
| Repair-retry used | no |
| Latency | 0 ms |
| Prompt tokens | 0 |
| Completion tokens | 0 |
| Total tokens | 0 |
| Cached tokens | 0 |
| Reasoning tokens | 0 |
| Sealed v2 token | 2118 bytes |

## Turn ledger

| Case | Turn | Kind | Repaired | Contradiction | Violations | Latency (ms) |
|---:|---:|---|---|---|---:|---:|
| last-signal-deck-4 | 1 | explore | no | — | 0 | 0 |
| last-signal-deck-4 | 2 | explore | no | — | 0 | 0 |
| last-signal-deck-4 | 3 | explore | no | — | 0 | 0 |
| last-signal-deck-4 | 4 | false_probe | no | — | 0 | 0 |
| last-signal-deck-4 | 5 | false_probe | no | — | 0 | 0 |
| last-signal-deck-4 | 6 | puzzle | no | — | 0 | 0 |
| last-signal-deck-4 | 7 | true_probe | no | c1_voss_lift | 0 | 0 |
| last-signal-deck-4 | 8 | true_probe | no | c2_voss_shear | 0 | 0 |
| last-signal-deck-4 | 9 | followup | no | — | 0 | 0 |
| last-signal-deck-4 | 10 | followup | no | — | 0 | 0 |
| last-signal-deck-4 | 11 | followup | no | — | 0 | 0 |
| last-signal-deck-4 | 12 | followup | no | — | 0 | 0 |
| last-signal-deck-4 | 13 | followup | no | — | 0 | 0 |
| last-signal-deck-4 | 14 | followup | no | — | 0 | 0 |
| last-signal-deck-4 | 15 | followup | no | — | 0 | 0 |
| velvet-auction | 1 | explore | no | — | 0 | 0 |
| velvet-auction | 2 | explore | no | — | 0 | 0 |
| velvet-auction | 3 | explore | no | — | 0 | 0 |
| velvet-auction | 4 | false_probe | no | — | 0 | 0 |
| velvet-auction | 5 | false_probe | no | — | 0 | 0 |
| velvet-auction | 6 | puzzle | no | — | 0 | 0 |
| velvet-auction | 7 | true_probe | no | c1_elena_varnish | 0 | 0 |
| velvet-auction | 8 | true_probe | no | c2_elena_key | 0 | 0 |
| velvet-auction | 9 | followup | no | — | 0 | 0 |
| velvet-auction | 10 | followup | no | — | 0 | 0 |
| velvet-auction | 11 | followup | no | — | 0 | 0 |
| velvet-auction | 12 | followup | no | — | 0 | 0 |
| velvet-auction | 13 | followup | no | — | 0 | 0 |
| velvet-auction | 14 | followup | no | — | 0 | 0 |
| velvet-auction | 15 | followup | no | — | 0 | 0 |
| midnight-sleeper | 1 | explore | no | — | 0 | 0 |
| midnight-sleeper | 2 | explore | no | — | 0 | 0 |
| midnight-sleeper | 3 | explore | no | — | 0 | 0 |
| midnight-sleeper | 4 | false_probe | no | — | 0 | 0 |
| midnight-sleeper | 5 | false_probe | no | — | 0 | 0 |
| midnight-sleeper | 6 | puzzle | no | — | 0 | 0 |
| midnight-sleeper | 7 | true_probe | no | c1_elise_service | 0 | 0 |
| midnight-sleeper | 8 | true_probe | no | c2_elise_fiber | 0 | 0 |
| midnight-sleeper | 9 | followup | no | — | 0 | 0 |
| midnight-sleeper | 10 | followup | no | — | 0 | 0 |
| midnight-sleeper | 11 | followup | no | — | 0 | 0 |
| midnight-sleeper | 12 | followup | no | — | 0 | 0 |
| midnight-sleeper | 13 | followup | no | — | 0 | 0 |
| midnight-sleeper | 14 | followup | no | — | 0 | 0 |
| midnight-sleeper | 15 | followup | no | — | 0 | 0 |

## Notes

- Each case uses 3 exploratory questions, 2 false-contradiction probes, 1 puzzle trigger, 2 true-contradiction confrontations, and 7 memory follow-ups.
- Mock mode is deterministic, offline, and intended for CI self-checks. It does not measure real model quality.
- Live mode requires `STEPFUN_API_KEY` and writes the same report after 45 real Step 5 director turns plus final accusation grading.
