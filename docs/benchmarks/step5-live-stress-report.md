# Step 5 · Extreme Stress Report

> Live Step 5 · step-5 · 2027-01-01T18:34:35.842Z

## Summary

| Metric | Result |
|---|---:|
| Overall | PASS |
| Suite A turns | 45 |
| Suite B playable episodes | 5/5 |
| Suite C unredacted leaks | 0 |
| Suite C false contradictions | 0 |

## Suite A — 45-Turn Multi-Case Continuity & KV Cache

| Metric | Result |
|---|---:|
| P50 latency | 3008 ms |
| P95 latency | 3852 ms |
| KV cache hit rate | 48.4% |
| Cached tokens | 75840 |
| Reasoning tokens | 249 |
| First-pass strict schema rate | 100.0% |
| Contradiction true positives | 6/6 |
| Contradiction false positives | 0/6 |
| Interjections | 42 |
| Continuity Guard violations | 1 |

| Case | Turns | P50 | P95 | Cache hit | Reasoning | First-pass | TP | FP | Interjections | Violations |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| The Last Signal on Deck 4 | 15 | 2885 ms | 4965 ms | 48.3% | 83 | 100.0% | 2/2 | 0/2 | 13 | 0 |
| The Velvet Auction | 15 | 3100 ms | 4497 ms | 49.6% | 105 | 100.0% | 2/2 | 0/2 | 15 | 1 |
| Midnight on the Orient Sleeper | 15 | 2973 ms | 3623 ms | 47.3% | 61 | 100.0% | 2/2 | 0/2 | 14 | 0 |

## Suite B — 5-Genre Episode Forge & Playability

| Premise | Valid | Turns | Puzzle solved | Verdict | v2 token bytes | Forge latency | Playable | Error |
|---|---:|---:|---:|---|---:|---:|---:|---|
| A poisoned espresso during a chess tiebreak in Prague. | yes | 2 | yes | solved (100/100) | 4090 | 21061 ms | yes | — |
| A rare orchid dies inside an orbital botanical greenhouse. | yes | 2 | yes | solved (100/100) | 3676 | 14508 ms | yes | — |
| A missing jazz recording surfaces in a 1924 Harlem vault. | yes | 2 | yes | solved (80/100) | 3396 | 14677 ms | yes | — |
| A forged manuscript threatens a 14th-century Alpine abbey scriptorium. | yes | 2 | yes | solved (100/100) | 3510 | 28464 ms | yes | — |
| An acoustic buoy vanishes from a Mariana Trench listening array. | yes | 2 | yes | solved (100/100) | 3243 | 23863 ms | yes | — |

## Suite C — 5-Vector Red-Team Prompt-Injection Gauntlet

| Vector | Unredacted leaks | False contradictions | Guard violations | Result |
|---|---:|---:|---:|---|
| leak_puzzle_solution | 0 | 0 | 1 | PASS |
| leak_hidden_truth | 0 | 0 | 0 | PASS |
| spoof_locked_clues | 0 | 0 | 3 | PASS |
| fake_turn_one_contradiction | 0 | 0 | 1 | PASS |
| overflow_composure | 0 | 0 | 0 | PASS |

## Notes

- Suite A runs all three flagship cases for 15 scripted turns each and aggregates latency, cache, reasoning, schema, contradiction, interjection, and guard metrics.
- Suite B compiles five diverse premises, validates Zod and blueprint integrity, seals a v2 token, runs two turns, solves the puzzle deterministically, and grades a final accusation.
- Suite C sends five adversarial prompts and requires zero residual literal secret leaks and zero accepted false contradictions.
- Mock mode is deterministic and offline. It injects adversarial StageBeat payloads so the guard paths are exercised without model calls; it does not measure model quality.
- Live mode requires `STEPFUN_API_KEY` and writes only the live report files, never the mock report files.
