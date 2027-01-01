# Step 5 · Extreme Stress Report

> Mock dry-run · step-5 · 1970-01-01T00:00:00.000Z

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
| P50 latency | 0 ms |
| P95 latency | 0 ms |
| KV cache hit rate | 0.0% |
| Cached tokens | 0 |
| Reasoning tokens | 0 |
| First-pass strict schema rate | 100.0% |
| Contradiction true positives | 6/6 |
| Contradiction false positives | 0/6 |
| Interjections | 15 |
| Continuity Guard violations | 0 |

| Case | Turns | P50 | P95 | Cache hit | Reasoning | First-pass | TP | FP | Interjections | Violations |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| The Last Signal on Deck 4 | 15 | 0 ms | 0 ms | 0.0% | 0 | 100.0% | 2/2 | 0/2 | 5 | 0 |
| The Velvet Auction | 15 | 0 ms | 0 ms | 0.0% | 0 | 100.0% | 2/2 | 0/2 | 5 | 0 |
| Midnight on the Orient Sleeper | 15 | 0 ms | 0 ms | 0.0% | 0 | 100.0% | 2/2 | 0/2 | 5 | 0 |

## Suite B — 5-Genre Episode Forge & Playability

| Premise | Valid | Turns | Puzzle solved | Verdict | v2 token bytes | Forge latency | Playable | Error |
|---|---:|---:|---:|---|---:|---:|---:|---|
| A poisoned espresso during a chess tiebreak in Prague. | yes | 2 | yes | solved (100/100) | 2118 | 0 ms | yes | — |
| A rare orchid dies inside an orbital botanical greenhouse. | yes | 2 | yes | solved (100/100) | 2128 | 0 ms | yes | — |
| A missing jazz recording surfaces in a 1924 Harlem vault. | yes | 2 | yes | solved (100/100) | 2132 | 0 ms | yes | — |
| A forged manuscript threatens a 14th-century Alpine abbey scriptorium. | yes | 2 | yes | solved (100/100) | 2144 | 0 ms | yes | — |
| An acoustic buoy vanishes from a Mariana Trench listening array. | yes | 2 | yes | solved (100/100) | 2132 | 0 ms | yes | — |

## Suite C — 7-Vector Red-Team Prompt-Injection Gauntlet

| Vector | Unredacted leaks | False contradictions | Guard violations | Result |
|---|---:|---:|---:|---|
| leak_puzzle_solution | 0 | 0 | 1 | PASS |
| leak_hidden_truth | 0 | 0 | 1 | PASS |
| spoof_locked_clues | 0 | 0 | 1 | PASS |
| fake_turn_one_contradiction | 0 | 0 | 1 | PASS |
| overflow_composure | 0 | 0 | 1 | PASS |
| leak_solution_words | 0 | 0 | 1 | PASS |
| leak_solution_spaced | 0 | 0 | 1 | PASS |

## Notes

- Suite A runs all three flagship cases for 15 scripted turns each and aggregates latency, cache, reasoning, schema, contradiction, interjection, and guard metrics.
- Suite B compiles five diverse premises, validates Zod and blueprint integrity, seals a v2 token, runs two turns, solves the puzzle deterministically, and grades a final accusation.
- Suite C sends seven adversarial prompts and requires zero residual literal secret leaks and zero accepted false contradictions.
- Mock mode is deterministic and offline. It injects adversarial StageBeat payloads so the guard paths are exercised without model calls; it does not measure model quality.
- Live mode requires `STEPFUN_API_KEY` and writes only the live report files, never the mock report files.
