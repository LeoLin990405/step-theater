# Step Theater Phase 4 — Formal Verification-First Suite & Ensemble Parlor Upgrade Plan

> **For agentic workers:** Execute this plan task-by-task in order (Tasks 19 through 22). Follow `/Users/leo/.gemini/config/skills/verification-first/SKILL.md` (v2.0.0) strictly: never inflate verdicts, never pass `-deadlock` to TLC, never treat Z3 `unknown` as `PROVED_UNSAT`, always enforce the Cross-Language TDD-Red Gate before patching production TypeScript, and always pair safety specs with `[WITN]` mutation + reachability witnesses.

**Goal:** Formally verify the critical deterministic ~10% of **Step Theater** across all 6 `verification-first` engines (Z3 SMT, SymPy, Lean 4 with 0 `sorry`, Quint, exhaustive deadlock-free TLA+ TLC, and live-code Hypothesis fuzzing), fix real CEGIS counterexamples in `src/lib/verdict.ts`, and elevate gameplay depth with Ensemble Suspect Interjections, Suspect Dossier Sheets, Dramatic Act Progression, and an in-app **Formal Proofs** tab inside Director Inspector.

**Architecture:** Formal artifacts live cleanly under `verify/` (`verify/spec.md`, `verify/vf.json`, Z3/SymPy/Hypothesis/Quint/TLA+/Lean 4 proofs, and machine-generated `verify/verification_report.json`) invoked via `python3 ~/.agents/skills/verification-first/scripts/vf.py run .`. Production Next.js code stays zero-dependency on formal tools at runtime and surfaces verified proof metadata cleanly inside the Inspector UI.

**Tech Stack:** Z3 5.5.0, SymPy 1.14, Hypothesis 6.179, Quint 0.35.1, TLA+ TLC, Lean 4.37.1 (`lake build`), Next.js 16, React 19, Zod v4, Vitest.

**Spec:** Extends `docs/SPEC.md`, `docs/DESIGN.md`, and establishes `verify/spec.md` (Feasible Solution Space).

## Global Verification-First Constraints (Non-Negotiable)

1. **Strict 6-Tier Verdict Taxonomy**: `PROVED_UNSAT` (Z3 explicit `res == unsat` with `s.set("timeout", 10000)`), `PROVED_LEAN` (`lake build` 0 `sorry`), `SYMBOLIC_PROVED` (SymPy), `MODEL_CHECKED_EXHAUSTIVE` (TLC exhaustive BFS with deadlock checking ENABLED — NEVER `-deadlock`), `FUZZED_ZERO_VIOLATIONS` (Hypothesis over live production code), `REGRESSION_CHECKED`.
2. **Ban Tautologies**: Model concrete subsystem state (`turn`, `unlockedClues`, `puzzleSolved`, `verifiedContradictions`, `composure`, `verdictSealed`, `clientVisibleSecrets`). Include v1 mutation witnesses (`expect_fail`) and Quint reachability witnesses (`expect_fail_invariants`).
3. **Cross-Language TDD-Red Gate**: Before patching any TypeScript bug found by Z3/Quint, reproduce it first as a failing native Vitest test on unmodified code.
4. **Honesty**: `verify/spec.md`, `docs/FORMAL_VERIFICATION.md`, and the in-app Formal Proofs tab MUST explicitly list **Assumptions** and **Unverified Boundaries** (e.g., LLM narrative quality, browser Web Audio quirks, cryptographic primitives of Node `crypto`).

---

### Task 19: Feasible Solution Space (`verify/spec.md`), CEGIS Verdict Fix, Z3 SMT, SymPy & Lean 4 (0 `sorry`) Proofs

**Files:**
- Create: `verify/spec.md` (4 mandatory sections: Hard Invariants with verdict tiers, Bounded Invariants, Explicit Assumptions, Unverified Boundaries)
- Create: `verify/verify_verdict_z3.py` (supports `--mode v1` `[WITN]` catching real counterexamples in unmodified `verdict.ts` AND `--mode v2` proving `PROVED_UNSAT` across score bounds `0 <= score <= 100`, 100-attainability, wrong-culprit 0-evidence = 0, strict outcome monotonicity, and composure step clamping)
- Create: `verify/verify_scoring_sympy.py` (`SYMBOLIC_PROVED` closed-form monotonicity & bounds of verdict scoring and composure clamping)
- Create: `verify/lean/lakefile.toml`, `verify/lean/lean-toolchain`, `verify/lean/StepTheaterProofs.lean` (`PROVED_LEAN` with 0 `sorry`, pure Lean 4.37.1 stdlib — no heavy Mathlib download — proving: `clamp_in_bounds`, `composure_step_bounded`, `composure_delta_lipschitz`, `verdict_score_bounded`, `verdict_solved_attainable_100`, `verdict_zero_on_empty_wrong`, `verdict_strict_tier_order`, `token_v2_min_len`)
- Modify: `src/lib/verdict.ts` (minimal CEGIS v2 fix ONLY AFTER reproducing TDD-Red in `tests/verdict.test.ts`!)
- Create: `tests/verdict.test.ts` (reproduces CEGIS counterexamples first, then pins v2 invariants: deduplicated `supportingClueIds`, 100-attainability even when a blueprint has a non-culprit witness contradiction, `0` score on wrong culprit + 0 evidence, strict score dominance `solved > partial > cold_case`)

**Exact CEGIS Counterexamples to Reproduce First (TDD-Red Gate):**
1. Current `src/lib/verdict.ts` filters `covered` by `contradiction.suspectId === culpritId` while dividing by `keyContradictions.length` (all contradictions): if a blueprint has 1 culprit contradiction and 1 non-culprit witness contradiction, a perfect accusation caps at `80/100` instead of `100/100` and reports a false missed contradiction!
2. Current `src/lib/verdict.ts` awards `15` points to a completely wrong accusation with `0` clues (`cold_case`), and fails to deduplicate repeated `clueIds` in `supportingClueIds`.
- **Clean v2 Formula**:
  - Deduplicate unlocked `supportingClueIds`.
  - Match `culpritContradictions = keyContradictions.filter(c => c.suspectId === culpritId)` (fallback to `keyContradictions` if empty); `covered = culpritContradictions.filter(c => supportingClueIds.includes(c.clueId))`; `missed = culpritContradictions.filter(...)`.
  - `score`: if `correctCulprit`: `60 + Math.round((40 * covered.length) / culpritContradictions.length)` (range `60..100`, reaches `100` iff all culprit contradictions covered); if `!correctCulprit`: `covered.length === 0 ? 0 : Math.round((35 * covered.length) / culpritContradictions.length)` (range `0..35`, strictly `< 60`, so `solved >= 61 > partial_correct(60) > partial_wrong(1..35) > cold_case(0)`!).
  - `outcome`: `correctCulprit && covered.length > 0 ? "solved" : (correctCulprit || covered.length > 0 ? "partial" : "cold_case")`.

- [ ] **Step 1: Write `verify/spec.md` with all 4 mandatory sections**
- [ ] **Step 2: Write `verify/verify_verdict_z3.py` (`--mode v1` and `--mode v2`) and run `--mode v1` via `python3 ~/.agents/skills/verification-first/scripts/vf.py python verify/verify_verdict_z3.py --mode v1` to confirm exact `SAT_COUNTEREXAMPLE`**
- [ ] **Step 3: TDD-Red Gate — Write `tests/verdict.test.ts` reproducing the exact Z3 counterexamples against unmodified `src/lib/verdict.ts` and confirm `pnpm test` FAILS on them**
- [ ] **Step 4: Apply minimal v2 fix to `src/lib/verdict.ts` (and update any affected expectations in `tests/api-routes.test.ts` / `tests/mock-director.test.ts`), confirm `pnpm test` PASSES and `verify_verdict_z3.py --mode v2` returns `PROVED_UNSAT`**
- [ ] **Step 5: Implement `verify/verify_scoring_sympy.py` (`SYMBOLIC_PROVED`) and `verify/lean/StepTheaterProofs.lean` (`lake build`, 0 `sorry`, `PROVED_LEAN`) and verify both pass**
- [ ] **Step 6: Run `pnpm typecheck && pnpm test && pnpm build` and commit**
  - `git add -A && git commit -m "feat(verify): add spec, CEGIS verdict fix, Z3 SMT, SymPy, and Lean 4 proofs (0 sorry)"`

---

### Task 20: Quint, Exhaustive Deadlock-Free TLA+ TLC, Live-Code Hypothesis Fuzzing & `verify-first run` Report

**Files:**
- Create: `verify/step_theater_v1.qnt` (`expect_fail` `[WITN]` modeling the unhardened Phase 1/2 bugs: auto-unlocking locked `presentedClueId` and LLM unlocking `puzzleRewardClue` before `puzzleSolved`)
- Create: `verify/step_theater_v2.qnt` (hardened Continuity Guard state machine under Adversarial LLM + Adversarial Client; safety invariant `invAll` + reachability witnesses `witnessNoSolved`, `witnessNoPuzzleSolved` listed under `expect_fail_invariants`)
- Create: `verify/StepTheater.tla` and `verify/StepTheater.cfg` (exhaustive finite-state BFS model checking with deadlock checking ENABLED via clean `ReplayCase` transition from `verdictSealed` back to `Init`; checks `InvSecretIsolation`, `InvPuzzleGate`, `InvComposureBounds`, `InvTurnBounds`, `InvContradictionRequiresUnlockedClue`)
- Create: `scripts/vf-bridge.ts` (lightweight JSON-over-stdio/CLI runner invoking live `applyContinuityGuard`, `projectPublicCase`, `gradeAccusation`, `sealBlueprint`/`unsealBlueprint`)
- Create: `verify/test_hypothesis_live.py` (Hypothesis property-based fuzzing calling live TypeScript code through `scripts/vf-bridge.ts` across >= 100 randomized adversarial cases — `FUZZED_ZERO_VIOLATIONS`)
- Create: `verify/vf.json` (complete `verify-first` manifest wiring all 6 engines + `[WITN]` witnesses)
- Generate: `verify/verification_report.json` via `python3 ~/.agents/skills/verification-first/scripts/vf.py run .` (exit code 0!)
- Log cross-project lesson via `python3 ~/.agents/skills/verification-first/scripts/vf.py log --dir . ...`

- [ ] **Step 1: Implement `verify/step_theater_v1.qnt`, `verify/step_theater_v2.qnt`, `verify/StepTheater.tla`, and `verify/StepTheater.cfg`**
- [ ] **Step 2: Implement `scripts/vf-bridge.ts` and `verify/test_hypothesis_live.py` (live-code Hypothesis fuzzing)**
- [ ] **Step 3: Create `verify/vf.json` and run `python3 ~/.agents/skills/verification-first/scripts/vf.py run .` — verify exit code `0` and inspect `verify/verification_report.json` confirming every engine passes and every `[WITN]` fails as expected**
- [ ] **Step 4: Run `python3 ~/.agents/skills/verification-first/scripts/vf.py log ...` to record CEGIS lessons in the cross-project ledger**
- [ ] **Step 5: Run `pnpm typecheck && pnpm test && pnpm build` and commit**
  - `git add -A && git commit -m "feat(verify): add Quint, exhaustive TLA+ TLC, live Hypothesis fuzzing, and verification report"`

---

### Task 21: Ensemble Parlor Interjections, Suspect Dossier Modal & Dramatic Act Arc

**Files:**
- Modify: `src/lib/schema.ts` (add optional nullable `interjection: { suspectId, speakerName, line }` to `StageBeatSchema`, ensuring strict JSON Schema nullable compatibility)
- Modify: `src/lib/continuity-guard.ts` (validate `interjection`: must reference an existing suspect != `speakerId`; coerce `speakerName` from blueprint; strip & record violation if invalid)
- Modify: `src/lib/stepfun-prompts.ts` & `src/lib/mock-director.ts` (instruct Step 5 when to emit a crisp 1-sentence ensemble interjection from another suspect in the room, and emit realistic interjections on contradiction / high-tension turns in `mock-director.ts`)
- Create: `src/components/SuspectDossierModal.tsx` (rich noir dossier card opened by clicking `"Public alibi"` / `"Dossier"` on a suspect card: larger `SuspectPortrait`, role, composure bar, public alibi, all pinned statements by this suspect, linked contradictions/hypotheses, and `"Address on stage"` CTA)
- Modify: `src/components/StageViewport.tsx` & `src/components/StageShell.tsx` (render dramatic `interjection` cue beneath main dialogue with mini silhouette; add understated **Act I / Act II / Climax** progression indicator in top bar; wire `SuspectDossierModal`)
- Test: `tests/continuity-guard.test.ts`, `tests/schema-and-projection.test.ts`, `tests/stage-components.test.tsx`

- [ ] **Step 1: Write failing tests for `interjection` nullable schema parsing, Continuity Guard rejecting self-interjection or unknown suspectId, and `SuspectDossierModal` + `interjection` rendering**
- [ ] **Step 2: Run `pnpm test` to verify failure**
- [ ] **Step 3: Implement `interjection` in `schema.ts`, `continuity-guard.ts`, `stepfun-prompts.ts`, `mock-director.ts`, build `SuspectDossierModal.tsx`, and wire Act arc + interjections into `StageViewport.tsx` & `StageShell.tsx`**
- [ ] **Step 4: Run `pnpm typecheck && pnpm test && pnpm build` and commit**
  - `git add -A && git commit -m "feat: add ensemble suspect interjections, suspect dossier modal, and dramatic act tracker"`

---

### Task 22: In-App "Formal Proofs" Tab in Director Inspector, `docs/FORMAL_VERIFICATION.md` & CI Sync

**Files:**
- Create: `src/lib/formal-proofs.ts` (typed build-time loader reading verified summary from `verify/verification_report.json` + explicit Assumptions & Unverified Boundaries — zero runtime FS risk in serverless because it imports static JSON or typed snapshot verified by unit test against `verify/verification_report.json`!)
- Modify: `src/components/DirectorInspectorDrawer.tsx` (add **"Formal Proofs"** tab displaying all 6 verification engines, exact 6-tier verdicts, Lean 4 theorems with 0 `sorry`, TLC exhaustive state count, witness checks, and honest Assumptions/Unverified Boundaries)
- Modify: `src/app/page.tsx` & `src/components/JudgeGuideModal.tsx` (add understated **"Verified guardrails · 6 engines"** pill on Marquee header + mention Formal Proofs tab inside Judge Guide)
- Create: `docs/FORMAL_VERIFICATION.md` (clean public technical report documenting the 6-engine suite, CEGIS counterexamples caught in `verdict.ts`, exact reproduction commands, and honest boundaries)
- Modify: `.github/workflows/ci.yml` & `README.md` (add `verify/verification_report.json` freshness/consistency assertion test in Vitest + add Formal Verification badge and section in `README.md`)
- Test: `tests/inspector-drawer.test.tsx`, `tests/formal-proofs.test.ts`

- [ ] **Step 1: Write failing tests in `tests/formal-proofs.test.ts` (verifies `verify/verification_report.json` exists, has exit/overall pass status, zero failures, and matches `FORMAL_PROOF_SUMMARY` surfaced to the UI) and `tests/inspector-drawer.test.tsx` (Formal Proofs tab renders verdicts & unverified boundaries while STILL never leaking `hiddenTruth` pre-verdict!)**
- [ ] **Step 2: Run `pnpm test` to verify failure**
- [ ] **Step 3: Implement `src/lib/formal-proofs.ts`, add Formal Proofs tab to `DirectorInspectorDrawer.tsx`, update `page.tsx`, `JudgeGuideModal.tsx`, `docs/FORMAL_VERIFICATION.md`, and `README.md`**
- [ ] **Step 4: Re-run full unified verification gate**
  - Run: `python3 ~/.agents/skills/verification-first/scripts/vf.py run . && pnpm typecheck && pnpm test && pnpm build && pnpm tsx scripts/bench-step5.ts --mock --case all --include-forge`
  - Expected: All 6 formal engines PASS (exit code 0) + all TypeScript/Vitest/Next build/benchmark checks PASS!
- [ ] **Step 5: Commit**
  - `git add -A && git commit -m "feat: surface 6-engine formal verification proofs in Director Inspector and docs"`
