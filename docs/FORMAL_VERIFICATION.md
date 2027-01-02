# Step Theater — Formal Verification

Step Theater uses a verification-first suite for the deterministic safety core: accusation scoring, Continuity Guard transitions, public projection, composure clamping, and sealed-token bounds. The product remains a Next.js application; none of the formal tools run in the browser or in a serverless request.

The authoritative machine output is [`verify/verification_report.json`](../verify/verification_report.json). The app imports that static build-time snapshot through [`src/lib/formal-proofs.ts`](../src/lib/formal-proofs.ts), and [`tests/formal-proofs.test.ts`](../tests/formal-proofs.test.ts) asserts that the UI summary stays synchronized with it.

## Six-engine suite

| Engine | Verdict | What it establishes |
|---|---|---|
| **Z3 SMT** | `PROVED_UNSAT` | Score bounds `0..100`, exact `100` attainability, zero score for a wrong culprit with no evidence, strict `solved > partial > cold_case` score ordering, and composure clamping. |
| **SymPy** | `SYMBOLIC_PROVED` | Closed-form verdict monotonicity/bounds and every feasible composure-clamp branch, including the Lipschitz step bound. |
| **Lean 4** | `PROVED_LEAN · 0 sorry` | Eight kernel-checked theorems: clamp bounds, composure step bounds, composure Lipschitz bound, verdict score bounds, `100` attainability, zero-evidence wrong score, strict tier order, and the v2 token minimum-length bound. |
| **TLA+ TLC** | `MODEL_CHECKED_EXHAUSTIVE` | Exhaustive BFS over the configured finite state graph: **2,801,302 distinct states** (5,862,911 generated), two-writer `expectedRevision` CAS (`StartConcurrentWriter` / `CommitConcurrentWriterCAS`), action properties `PropMonotonicStorage` + `PropStaleRevisionMustReject`, raw-input biconditional `InvAccuseExact`, turn-neutral `SolvePuzzle`, deadlock checking enabled, no invariant or temporal violations. |
| **Quint** | `FUZZED_ZERO_VIOLATIONS` | Hardened two-writer state machine over **500 samples × 25 steps**, checking raw-input `invAccuseExact`, `invStepMonotonicity`, `invStaleRevisionMustReject`, puzzle, clue, contradiction, composure, verdict, replay, and non-tautological secret-isolation invariants. |
| **Live Hypothesis** | `FUZZED_ZERO_VIOLATIONS` | 9 live-code property suites invoke the production TypeScript modules across all three flagship cases through `scripts/vf-bridge.ts` (Continuity Guard, Secret-Leak Guard v1/v2, public projection, accusation grading, v2 sealed tokens, two-writer `expectedRevision` + non-resurrection storage CAS, cross-midnight timeline overlaps, and readiness/composure bounds). |

The suite also reports **`12/12 [WITN]`** expected-failure checks (automated Z3 `v1` CEGIS witness `verify_verdict_z3_v1_witness.py`, five `v1` Quint fault witnesses including `invVerdictIrreversible` for pre-CAS concurrent tab verdict erasure, and six `v2` reachability witnesses for `solved`, `partial`, `cold_case`, `puzzleSolved`, `staleWritesBlocked`, and `staleRevBlockedCount`). These are not passes in the ordinary sense: each witness must fail with a concrete counterexample or reachability trace, proving that the model can detect the original bug or reach the hardened state.

## CEGIS counterexamples caught in `verdict.ts`

The formal models were run against the pre-fix formula first. Each counterexample was reproduced as a failing native Vitest test before production code changed.

### 1. Non-culprit contradiction diluted a perfect accusation

A blueprint with one culprit-owned contradiction and one non-culprit witness contradiction produced:

```text
total=2 culprit=1 covered=1 correct=true score=80 expected=100
```

The old code divided culprit coverage by all contradictions, so a perfect accusation could never reach `100` and reported a false missed contradiction.

**Fix:** compute coverage against culprit-owned contradictions, falling back to all contradictions only when no culprit-owned contradiction exists.

### 2. Wrong accusation with no evidence scored points; clue IDs were not deduplicated

Two concrete v1 witnesses were found:

```text
correct=false covered=0 score=15 expected=0
submitted=2 distinct=1 supportingClueIds.length=2 expected=1
```

**Fix:** a wrong culprit with zero covered evidence now scores `0`, and `supportingClueIds` is deduplicated before grading.

The resulting v2 formula is:

```text
correct culprit: 60 + round(40 * covered / relevant)
wrong culprit:   0 when covered = 0, otherwise round(35 * covered / relevant)
```

## Modeled safety core

The state models cover concrete variables rather than derived “synced” booleans: `turn`, `unlockedClues`, `puzzleSolved`, `verifiedContradictions`, `composure`, `presentedClueId`, `outcome`, `verdictSealed`, and `clientVisibleSecrets`.

The TLA+ model explicitly distinguishes pre-verdict from post-verdict secret visibility, derives verdict outcomes from concrete inputs, and models two concurrent writers competing on `expectedRevision`:

- `Init`, `ReplayCase`, and every pre-verdict action keep `clientVisibleSecrets = {}`.
- `Accuse` quantifies over `(accusedCulprit, submittedClues)`, records the raw `accuseSubmittedClues` and `accuseUnlockedAtVerdict` sets, derives `outcome' \in {"solved", "partial", "cold_case"}`, and sets `clientVisibleSecrets' = {"hiddenTruth"}`.
- `InvAccuseExact` independently recomputes coverage from `accuseSubmittedClues \cap accuseUnlockedAtVerdict` and asserts exact biconditionals for `solved`, `partial`, and `cold_case`.
- `PropMonotonicStorage` is a TLC action property asserting that within the same session (`sessionEpoch' = sessionEpoch`), a sealed verdict is irreversible and its outcome is immutable, `turn` never rolls back, `puzzleSolved` never unsolves, and `revision` never decreases.
- `PropStaleRevisionMustReject` is a TLC action property asserting that whenever a concurrent writer commits with `writerBaseRev # revision`, storage rejects it with zero mutation to `turn`, `revision`, `verdictSealed`, `outcome`, or `puzzleSolved`.
- `InvSecretIsolation == (~verdictSealed) => (clientVisibleSecrets = {})`.

This matches the real `/api/director/accuse` reveal and prevents a tautological constant-variable check.

## Reproduce the suite

From the repository root, use the workflow that matches your goal:

### A. Verify checked-in formal evidence (matches CI; formal proof files remain untouched)

Note: the final `bench-step5 --mock` and `stress-step5 --mock` commands refresh local benchmark reports under `docs/benchmarks/`; formal proof files under `verify/` are never modified by Path A.

```bash
pnpm tsx scripts/check-verify-freshness.ts && \
  pnpm typecheck && pnpm test && pnpm build && \
  pnpm tsx scripts/bench-step5.ts --mock --case all --include-forge && \
  pnpm stress:step5 -- --mock
```

### B. Regenerate formal proofs from scratch and re-bind attestation

Because `vf.py run .` writes a fresh `verify/verification_report.json` with a new timestamp, re-run `check-verify-freshness.ts --write` right after a passing 6-engine run so `verify/vf-attestation.json` binds the newly generated report before running the product test gate:

```bash
python3 ~/.agents/skills/verification-first/scripts/vf.py run . && \
  pnpm tsx scripts/check-verify-freshness.ts --write && \
  pnpm tsx scripts/check-verify-freshness.ts && \
  pnpm typecheck && pnpm test && pnpm build && \
  pnpm tsx scripts/bench-step5.ts --mock --case all --include-forge && \
  pnpm stress:step5 -- --mock
```

Useful focused commands:

```bash
# Expected-failure v1 verdict witnesses (must exit nonzero with SAT counterexamples)
python3 ~/.agents/skills/verification-first/scripts/vf.py python verify/verify_verdict_z3.py --mode v1

# Hardened Z3 proofs
python3 ~/.agents/skills/verification-first/scripts/vf.py python verify/verify_verdict_z3.py --mode v2

# Exhaustive TLA+ model check with deadlock checking enabled
cd verify && tlc -cleanup -workers auto -config StepTheater.cfg StepTheater.tla

# Lean 4 kernel check
cd verify/lean && lake build

# Live-code Hypothesis properties
python3 ~/.agents/skills/verification-first/scripts/vf.py pytest -q verify/test_hypothesis_live.py
```

`vf.py run .` exits nonzero if an ordinary check fails, a witness unexpectedly passes, or a solver returns `unknown`. The checked-in report is refreshed only by that command.

## In-app proof surface

Press `I` to open the Director Inspector. It keeps live Step 5 telemetry visible and adds three views:

1. **Sanitized StageBeat** — client-safe structured output only.
2. **Formal Proofs** — all six engines, exact verdict tiers, `12/12 [WITN]`, CEGIS fixes, assumptions, and unverified boundaries.
3. **Director's Cut** — rendered only after `ledger.verdict` exists.

The Formal Proofs summary contains no case blueprint, suspect secret, culprit ID, motive, puzzle solution, or hidden truth. The landing-page **6-engine verified** pill appears only when the imported machine report is passing.

## Explicit assumptions

1. Inputs have passed the Zod case, ledger, stage-beat, and API request schemas.
2. The ledger is server-authoritative during a turn; model output and browser-proposed state are adversarial.
3. Scoring and composure arithmetic operates only on bounded finite numbers after validation.
4. Node's AES-256-GCM, SHA-256, base64url, and zlib implementations provide their documented correctness and authentication properties.
5. The finite Quint/TLA+ domains represent the current three-suspect schema and must be extended if that schema grows.

## Unverified boundaries

- **LLM narrative quality:** the proofs verify state guards, not compelling dialogue, factual consistency, or dramatic effectiveness.
- **Model-to-code equivalence:** the formal models mirror documented formulas. TDD-Red and live Hypothesis reduce drift but cannot prove every future refactor equivalent.
- **Cryptographic primitives:** token evidence covers application validation and encoded-length bounds, not the mathematical security of AES-GCM, SHA-256, or the platform RNG.
- **Browser/runtime behavior:** Web Audio quirks, localStorage corruption, hostile DevTools modification, storage quotas, and cross-browser behavior remain outside the models.
- **Concurrency and deployment:** the models are sequential; multi-tab races, serverless cold starts, secret rotation, network failures, and API availability are not formally verified.
- **Finite-state scope:** TLC is exhaustive only for the configured finite constants. Quint and Hypothesis are sampled evidence, not universal proofs.

## Maintenance rule

Any change to verdict scoring, composure math, Continuity Guard state transitions, public projection, or token encoding must update the corresponding formal artifact, reproduce any new counterexample as a failing native test, regenerate `verify/verification_report.json`, and re-run the full product gate.
