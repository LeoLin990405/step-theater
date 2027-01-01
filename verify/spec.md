# Step Theater — Feasible Solution Space

This specification covers the deterministic safety-critical core exercised by Wave 9: accusation scoring, Continuity Guard state transitions, public projection, sealed custom-case tokens, and deterministic narrative secret redaction. It is intentionally narrower than the product specification in `docs/SPEC.md`.

## Hard Invariants

| ID | Invariant | Primary evidence / verdict tier |
|---|---|---|
| H1 | `gradeAccusation` returns an integer score in `0..100` for every schema-valid blueprint, ledger, and accusation. | Z3 `PROVED_UNSAT`; SymPy `SYMBOLIC_PROVED`; Lean `PROVED_LEAN` |
| H2 | A correct accusation covering every culprit-owned contradiction scores exactly `100`; non-culprit contradictions never dilute the culprit denominator. | Z3 `PROVED_UNSAT`; Lean `PROVED_LEAN`; Vitest regression |
| H3 | A wrong accusation with zero unlocked supporting clues scores exactly `0` and is a `cold_case`. | Z3 `PROVED_UNSAT`; Lean `PROVED_LEAN`; Vitest regression |
| H4 | Outcome scores are strictly ordered: every `solved` score exceeds every `partial` score, and every `partial` score exceeds every `cold_case` score. | Z3 `PROVED_UNSAT`; Lean `PROVED_LEAN`; Vitest regression |
| H5 | `supportingClueIds` contains each unlocked submitted clue at most once. | Live Hypothesis `FUZZED_ZERO_VIOLATIONS`; Vitest regression `TESTED_ONLY` (Lean 4 proves the numeric scoring kernel over deduplicated counts, not TypeScript list deduplication) |
| H6 | A locked `presentedClueId` (including a clue discovered only during the current turn) is never auto-unlocked or recorded as accepted history. | Quint v1 `[WITN]` (`invNoClientAutoUnlock`); v2 `invAll`; TLC `MODEL_CHECKED_EXHAUSTIVE`; live Hypothesis fuzzing |
| H7 | The LLM cannot unlock `puzzle.unlocksClueId` before `puzzleSolved` is true. | Quint v1 `[WITN]` (`invPuzzleRewardGate`); v2 `invAll`; TLC `InvPuzzleGate`; live Hypothesis fuzzing |
| H8 | A verified contradiction must match hidden truth, reference an already-unlocked clue before the turn, match the turn's presented clue and addressed suspect, and never duplicate. | TLC `InvContradictionRequiresUnlockedClue` (unlocked-clue sub-property); live Hypothesis fuzzing + Vitest regression (full suspect/clue grounding) |
| H9 | Multiple per-suspect composure deltas in one turn are aggregated before rounding and clamped once to `[-35, 15]`; resulting composure remains in `0..100`; one turn changes composure by at most `35`. | Z3 `PROVED_UNSAT`; SymPy `SYMBOLIC_PROVED` (7 feasible / 2 infeasible clamp branches); Lean `PROVED_LEAN`; TLC `InvComposureBounds`; live Hypothesis fuzzing |
| H10 | Turn number never exceeds `maxTurns`; `SolvePuzzle` is turn-neutral (valid even at `turn == maxTurns`); sealed verdict states (`solved`, `partial`, `cold_case`) admit a clean replay transition rather than a deadlock. | TLC `InvTurnBounds` with deadlock checking enabled; Quint v2 `witnessNoSolved` / `witnessNoPartial` / `witnessNoPuzzleSolved` |
| H11 | Public projection never contains `hiddenTruth`, suspect secrets/motives, clue contradiction metadata, puzzle solution, or locked clue summaries; `clientVisibleSecrets` transitions `{} -> {"hiddenTruth"}` only after `verdictSealed`. | Quint v1 `[WITN]` (`invSecretIsolation`); v2 `invSecretIsolation`; TLC `InvSecretIsolation`; live Hypothesis fuzzing |
| H12 | v2 sealed tokens round-trip valid blueprints, reject tampering, and satisfy the minimum encoded-length bound. | Lean `PROVED_LEAN` for the length bound; live Hypothesis fuzzing; existing cryptographic regression tests |
| H13 | Before puzzle solve, narrative fields redact internal schema keys plus standalone, hyphen/en-dash, delimited-digit, spoken-digit-word, switch-board state, and case-insensitive alphanumeric solution leaks; colon-separated `HH:MM` timestamps remain unchanged. After solve, solution variants may appear but schema keys remain redacted. | Live Hypothesis `FUZZED_ZERO_VIOLATIONS`; Vitest regression |

### Mutation and reachability witnesses

- `verify/step_theater_v1.qnt` and `verify/verify_verdict_z3.py --mode v1` are expected-failure mutation witnesses. They must fail with concrete counterexamples before the hardened models pass.
- `witnessNoSolved` and `witnessNoPuzzleSolved` in `verify/step_theater_v2.qnt` are expected-failure reachability witnesses. Their failure proves the corresponding hardened states are reachable rather than vacuous.

## Bounded Invariants

| ID | Bound | Evidence |
|---|---|---|
| B1 | For `2 <= totalContradictions <= 6`, `0 <= covered <= culpritContradictions`, score error from the closed-form rational value is at most `0.5` before integer rounding. | Z3 and SymPy |
| B2 | For raw delta in `[-1000, 1000]`, clamped delta error from the raw value is at most `1035` and the post-step composure error from `current + rawDelta` is at most `1070`. | Z3 and SymPy |
| B3 | Hypothesis executes at least 100 generated examples per run; this is a sampling bound, not a universal proof. | `FUZZED_ZERO_VIOLATIONS` |
| B4 | Quint randomized runs use at least 200 samples and 20 steps; TLA+ exploration is exhaustive only over the finite state constants declared in `StepTheater.cfg`. | `FUZZED_ZERO_VIOLATIONS` / `MODEL_CHECKED_EXHAUSTIVE` |
| B5 | Secret-leak variant fuzzing samples delimited/spoken 4-digit chains, 3-bit switch-board sequences, and valid `HH:MM` timestamps for at least 100 generated examples per run; unit regressions cover the full 3–6 digit and length-at-least-4 alphanumeric bounds. | `FUZZED_ZERO_VIOLATIONS` / `REGRESSION_CHECKED` |

## Explicit Assumptions

1. Inputs reaching production helpers have first passed `CaseBlueprintSchema`, `SessionLedgerSchema`, `StageBeatSchema`, and API request validation.
2. Blueprint IDs are unique; the culprit references an existing suspect; every contradiction references existing suspect and clue IDs; `keyContradictions.length` is in `2..6`.
3. The ledger is server-authoritative during a turn. The browser may propose state, but API routes validate it and the Continuity Guard treats model output as adversarial. `puzzleSolved` is authoritative for whether the exact solution may appear in narrative prose.
4. JavaScript number arithmetic is used only on bounded integers or finite numbers in the declared ranges; no `NaN` or infinity reaches scoring/composure logic after schema validation.
5. Node's AES-256-GCM, SHA-256, base64url, and zlib implementations provide their documented correctness and authentication properties.
6. The finite Quint/TLA+ constants are representative of the production three-suspect schema; arbitrary future schema expansion requires extending the models.

## Unverified Boundaries

- **LLM narrative quality and factual consistency:** formal models verify state guards, not whether dialogue is compelling or semantically truthful.
- **Secret-redaction semantics:** H13 covers the declared literal schema tokens and exact standalone, delimited, spoken-word, switch-board, and case-insensitive alphanumeric solution forms. Paraphrases, homoglyphs, OCR variants, and secrets embedded in other fields remain outside this invariant; schema minimization, public projection, and human review are the defense layers.
- **Model-to-code equivalence:** Z3/SymPy/Lean mirror the documented formulas; the Cross-Language TDD-Red Gate and live Hypothesis bridge reduce drift but do not prove the mirrors identical for every future refactor.
- **Cryptographic primitives:** token proofs cover encoding bounds and application-level validation, not the mathematical security of AES-GCM, SHA-256, or the platform RNG.
- **Browser/runtime behavior:** Web Audio, localStorage corruption, hostile DevTools modification, and cross-browser storage quotas are outside these proofs; API validation and secret-free projection are the defense layers.
- **Concurrency and deployment:** models are sequential. Multi-tab races, serverless cold-start secret rotation, and network/API availability are not formally verified.
- **Finite-state scope:** TLC exhaustiveness applies only to the configured finite domains; Quint randomized simulation is not exhaustive.
