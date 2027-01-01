# Phase 7 — Full 32-Item Adversarial Audit Remediation Plan (Grade C → Production Ready)

> **Source**: Independent 6-squad adversarial audit (`step-theater-audit-acf6197.md`) against `HEAD = acf6197`.
> **Scope**: Resolve **all 9 P1 + all 19 P2 + all 4 P3 = 32/32 findings** in two clean TDD waves (Wave 7A: Runtime Safety, Timeout/Budget, Guard & UI; Wave 7B: Stress True Gate, 6-Engine Formal Alignment & CI Guardrails).
> **Discipline**: TDD-Red gate FIRST for every single finding (prove failure on old code -> minimal fix -> green test -> commit per task). Zero `sorry`, zero `axiom`, zero `-deadlock`, zero secret leakage.

---

## Wave 7A — Core Runtime Safety, Timeout Budgets, Guard Semantics & UI Robustness

### Task 31 — Integer Timeouts, Body Timeout Classification, Unified Deadline & Usage Aggregation (`#03`, `#04`, `#05`, `#27`)
- **`#03` (`src/lib/stepfun-client.ts`, `src/lib/forge-runner.ts`)**:
  - Floor final timeout to an integer (`Math.floor(Math.min(timeoutMs, remainingDeadlineMs))`) BEFORE calling `AbortSignal.timeout(...)`; if `< 1`, immediately throw typed `Step5UpstreamError(..., { kind: "timeout", code: "UPSTREAM_TIMEOUT" })` without creating a timer or throwing `RangeError [ERR_OUT_OF_RANGE]`.
  - Also pass integer `Math.floor(Math.min(hedgeTimeoutMs, remainingBudgetMs))` from `forgeCaseWithTimeoutHedge`.
- **`#04` (`src/lib/stepfun-client.ts`)**:
  - Share timeout/network error classification across `fetchImpl(...)` AND `response.text()`: if `signal.aborted` or error name is `AbortError`/`TimeoutError`, classify as `kind: "timeout", code: "UPSTREAM_TIMEOUT"` so body-read timeouts are eligible for budgeted hedge retry; keep genuine connection resets as `kind: "network", code: "UPSTREAM_NETWORK"`.
- **`#05` (`src/app/api/director/turn/route.ts`, `src/app/api/director/accuse/route.ts`, `src/app/api/forge/route.ts`, `src/lib/stepfun-client.ts`, `src/lib/forge-runner.ts`)**:
  - Compute a single route-entry `deadlineAt = performance.now() + 57_000` (inside Vercel's `maxDuration = 60`) and propagate it through ALL retries, format fallbacks, and schema-repair attempts.
  - Re-check `deadlineAt` after `response.text()`, after schema parsing, and right before returning success in `forgeCaseWithTimeoutHedge` and `callStep5Structured`; if expired, throw typed `UPSTREAM_TIMEOUT` instead of delivering a late response.
- **`#27` (`src/lib/stepfun-client.ts`)**:
  - Accumulate `usage` (`promptTokens`, `completionTokens`, `totalTokens`, `cachedTokens`, `reasoningTokens`) across EVERY parseable response in the retry/fallback/repair loop instead of discarding the first attempt's usage.
- **TDD-Red Tests**: Real `callStep5Structured` + loopback/fake fetch with fractional clocks (`32004.5 ms`, `0.5 ms`), body-read timeout vs connection reset, `40 + 25` over-budget repair rejection, and multi-attempt usage accumulation (`20+20=40` prompt tokens, weighted cache rate).

### Task 32 — Unified Submittable Puzzle Contracts, Forge Cross-Field Integrity & Sleeper Copy Fix (`#02`, `#28`, `#30`)
- **`#02` (`src/lib/schema.ts`, `src/lib/validate-blueprint.ts`, `src/lib/stepfun-prompts.ts`, `src/app/api/puzzle/solve/route.ts`, `src/components/InlinePuzzleCard.tsx`)**:
  - Enforce exact widget-submittable puzzle solution contracts everywhere:
    - `code_lock`: `^[0-9]{4}$`
    - `switch_board`: `^[01]{3}$`
    - `redacted_doc`: `^[A-Z0-9]{4}$` (normalized uppercase on submit & validation)
  - Update `buildForgeMessages` to explicitly state these exact formats (`code_lock`: 4 digits `0-9`, `switch_board`: 3 binary digits `0`/`1`, `redacted_doc`: 4 uppercase alphanumeric characters `A-Z0-9`).
- **`#28` (`src/lib/validate-blueprint.ts`, `src/app/api/forge/route.ts`, `src/lib/schema.ts`)**:
  - Add Forge-specific integrity rules (`validateForgedBlueprintIntegrity` or `isForged: true` mode on `validateBlueprintIntegrity` AND wire validation inside the schema check passed to `forgeCaseWithTimeoutHedge` so invalid cross-field forged blueprints trigger the single built-in schema-repair retry before returning 422!):
    - `hintClueId` MUST reference a clue with `startsUnlocked === true` and `hintClueId !== unlocksClueId`.
    - Exactly `2` `keyContradictions` for forged episodes.
    - For `redacted_doc`, `redactedLines` MUST have 3 to 5 entries; for `code_lock` / `switch_board`, `redactedLines` must be absent/empty.
    - `openingScene.choices[].suggestedClueId` MUST be absent/null OR reference a clue with `startsUnlocked === true`.
- **`#30` (`src/cases/midnight-sleeper.ts`)**:
  - Fix puzzle prompt wording from `"four-digit carriage number followed by the minute"` to `"two-digit carriage number followed by the two-digit minute"`.
- **TDD-Red Tests**: Reject `(code_lock, A7B2)`, `(switch_board, 1010)`, `(redacted_doc, CARR12)`, locked `hintClueId`, `hintClueId === unlocksClueId`, 3 contradictions on Forge, opening choice pointing to locked clue, and 0/6 `redactedLines`; verify all 3 flagship cases + all 3 forged puzzle kinds submit cleanly through `InlinePuzzleCard` -> `/api/puzzle/solve`.

### Task 33 — Continuity Guard Action Grounding, Before/After Clue Sets, Per-Turn Composure Aggregation, Short Fallback IDs & Verdict Denominator (`#10`, `#11`, `#12`, `#13`, `#20`)
- **`#10` & `#11` (`src/lib/continuity-guard.ts`, `src/app/api/director/turn/route.ts`, `src/lib/mock-director.ts`, `scripts/bench-step5.ts`, `scripts/stress-step5.ts`, `scripts/vf-bridge.ts`)**:
  - Pass `targetSuspectId?: string` alongside `presentedClueId?: string` into `applyContinuityGuard` (backward-compatible options or trailing parameter; keep existing signature ergonomic).
  - Split clue sets cleanly into `unlockedBefore = new Set(ledger.unlockedClueIds)` and `unlockedAfter` (after valid `unlockedClueIds` additions):
    - Validate `presentedClueId` strictly against `unlockedBefore` (clues discovered THIS turn cannot retroactively count as presented BEFORE the turn!).
    - Require `contradictionVerified` to match the turn's actual accepted `presentedClueId` (from `unlockedBefore`) AND matching suspect (`targetSuspectId === matched.suspectId`, or if `targetSuspectId` omitted, reject ungrounded contradiction unless explicitly targeted to that suspect — specifically require BOTH `acceptedPresentedClueId === matched.clueId` AND `targetSuspectId === matched.suspectId`!).
    - Validate `choices[].suggestedClueId` against `unlockedAfter` (next turn suggestions CAN use newly discovered clues).
- **`#12` (`src/lib/continuity-guard.ts`)**:
  - Aggregate multiple `composureDeltas` targeting the same `suspectId` within a single turn BEFORE rounding and clamping once to `[-35, +15]` (recording a violation whenever duplicate suspect deltas are merged or the aggregated delta is clamped), guaranteeing true single-turn bound `[-35, +15]` matching spec H9 / Z3 / Lean.
- **`#13` (`src/lib/continuity-guard.ts`)**:
  - Generate short collision-free fallback choice IDs (`fallback_choice_1`, `fallback_choice_2`, …) instead of `ask_${suspect.id}` so a 120-char `suspect.id` NEVER produces a 124-char choice ID that breaks `SessionLedgerSchema`.
- **`#20` (`src/lib/verdict-scorecard.ts`, `src/components/VerdictPlaybill.tsx`)**:
  - Use `verdict.coveredContradictionIds.length + verdict.missedContradictionIds.length` as the contradiction coverage denominator so a 100/100 verdict with 0 missed contradictions displays `1/1` instead of `1/2`.
- **TDD-Red Tests**: Cover all 5 bugs explicitly (ungrounded contradiction rejected, same-turn newly unlocked clue cannot be presented retroactively, two `-35` deltas clamp to single `-35` (`82 -> 47`), 120-char suspect ID produces valid `SessionLedgerSchema`, 100/100 verdict scorecard shows `1/1`).

### Task 34 — Frontend Concurrency Lock, Storage Failure Recovery, A11y/IME/UV Contrast, Shared Link Cleanup, Engine 3-State & Desktop Layout (`#01`, `#06`, `#14`, `#15`, `#16`, `#17`, `#18`, `#19`, `#21`, `#22`, `#23`, `#29`)
- **`#01` (`src/components/StageShell.tsx`, `src/components/InlinePuzzleCard.tsx`, `src/components/AccusationModal.tsx`)**:
  - Introduce a shared synchronous mutation lock (`pendingMutationRef` + `isMutating` state) and monotonically increasing `operationSeqRef` + `sessionIdRef` across `Act`, `Solve Puzzle`, `Accuse`, and `Replay`.
  - Disable conflicting write controls while any mutation is in flight; ignore any late response whose `seq` or `sessionId` is stale, or if the current ledger already has a `verdict` (verdict is strictly irreversible!).
- **`#06` & `#21` (`src/lib/storage.ts`, `src/components/StageShell.tsx`, `src/app/play/[sessionId]/page.tsx`)**:
  - In `storage.ts`: snapshot all keys BEFORE iterating/removing corrupt records so adjacent valid sessions are never skipped; wrap `getItem` AND `removeItem` inside independent `try/catch` blocks so storage exceptions never escape `loadSession`/`findResumableSession`.
  - In `StageShell.tsx`: check the boolean return of `saveSession(...)` on EVERY write (`Act`, `Solve`, `Accuse`, `Replay`, hypothesis edits). Keep in-memory state intact and display a persistent, accessible `role="alert"` unsaved-progress banner with a one-click **"Retry save"** button that clears once persistence succeeds; on `Replay` save failure, do NOT navigate to a non-existent session.
- **`#14` (`src/components/StageShell.tsx`, `src/lib/storage.ts`)**:
  - Disable `Act` when `ledger.turn >= caseView.maxTurns` (with clear nudge to `Accuse`).
  - In `findResumableSession`, allow resuming ANY session without `ledger.verdict` (including sessions at `turn === maxTurns` that are ready for final accusation!).
- **`#15` (`src/components/StageShell.tsx`)**:
  - Truncate quoted statement inside `buildStatementChallengePrompt` so total prompt length is ALWAYS `<= 500` characters (even for 480-char quotes and double-digit turn numbers / surrogate-pair emojis).
- **`#16` (`src/components/StageShell.tsx`)**:
  - Guard both textarea `Enter` and global shortcuts against IME composition (`event.nativeEvent.isComposing || event.keyCode === 229`).
- **`#17` (`src/components/AccusationModal.tsx`, `src/components/StageShell.tsx`, `src/components/DirectorInspectorDrawer.tsx`, `src/components/PlayscriptHistoryDrawer.tsx`, `src/components/DeductionBoard.tsx`, `src/components/SuspectDossierModal.tsx`, `src/components/JudgeGuideModal.tsx`)**:
  - Add a shared modal focus-trap hook (`src/lib/use-modal-focus.ts`): saves opener element, focuses first focusable inside active modal/drawer (including mobile Evidence drawer!), traps `Tab` / `Shift+Tab` inside the topmost modal, blocks global hotkeys (`B/H/I/M/1-3/?`) while any modal/drawer is open, routes `Escape` only to the topmost layer, and restores focus to the trigger element on close.
- **`#18` (`src/components/InlinePuzzleCard.tsx`)**:
  - When `uvOn` is true (`bg-[#202019]`), switch heading, subtitle, body lines, revealed stamps, and status hint to high-contrast light ink (`text-stage-ink-light` / `text-[#F2ECE0]` / `text-[#F5C563]`, contrast >= 4.5:1!).
- **`#19` (`src/lib/stagehand-hint.ts`, `src/components/StageShell.tsx`)**:
  - Extract a single shared helper `isPuzzleAvailable(caseView, ledger)`: returns `true` when `!ledger.puzzleSolved && ledger.unlockedClueIds.includes(caseView.puzzle.hintClueId) && (ledger.turn >= 2 || ledger.history.some((h) => h.beat.puzzleTriggered))`, used identically by `StageShell` and `stagehand-hint`.
- **`#22` (`src/app/play/shared/page.tsx`)**:
  - Use `AbortController` in `useEffect` cleanup AND check `if (!active) return` BEFORE `createStoredSession` / `saveSession` / `router.replace`.
- **`#23` (`src/components/EngineBadge.tsx`, `src/components/StageShell.tsx`, `src/app/page.tsx`, `src/components/TheaterMarquee.tsx`)**:
  - Explicitly distinguish 3 health states: `mock` (`Offline Demo`), `live-ready` (`Live · Step 5`), and `unavailable` (`Live · Unconfigured` — warning banner + disabled live actions instead of falsely claiming `Offline Demo`!).
- **`#29` (`src/components/StageShell.tsx`)**:
  - Replace hardcoded `lg:h-[calc(100vh-74px)]` with a proper `h-dvh flex flex-col` outer shell + `flex-1 min-h-0` main grid so `Act` is NEVER clipped at the bottom on 1440×900 or 1024×768!
- **TDD-Red Tests**: Add targeted Vitest/RTL tests covering deferred-response race ordering (`#01`), quota error banner & retry (`#06`), storage key snapshot & exception isolation (`#21`), `maxTurns` resume & disable (`#14`), 480-char statement prompt `<= 500` (`#15`), IME `isComposing` (`#16`), modal focus trap & hotkey suppression (`#17`), UV light classes (`#18`), shared `isPuzzleAvailable` (`#19`), shared page unmount cancellation (`#22`), and 3-state engine badge (`#23`).

---

## Wave 7B — Stress True Gate, 6-Engine Formal Alignment & CI Guardrails

### Task 35 — Strict Stress & Benchmark Release Gates (`#07`)
- In `scripts/stress-step5.ts` & `scripts/bench-step5.ts`:
  - Route live Forge in `stress-step5.ts` through `forgeCaseWithTimeoutHedge` (same 57s production budget as `/api/forge`!).
  - In Suite B: DO NOT bypass the puzzle solver by mutating `puzzleSolved = true`; validate that the puzzle solution is widget-submittable (`isPuzzleSolutionSubmittable(blueprint.puzzle)`) AND run the real puzzle solver logic (`solvePuzzleAttempt(blueprint, attempt)`)!
  - Record separate fields per episode: `valid`, `widgetSubmittable`, `turnsRun`, `puzzleSolved`, `verdictOutcome`, `verdictScore`, `fullSolve`, `playable`.
  - Tighten `summary.pass` so release gate FAILS unless:
    - `suiteA.totalTurns === 45`
    - `suiteA.metrics.contradictionTruePositives === suiteA.metrics.truePositiveProbes` (all 6/6 TP!)
    - `suiteA.metrics.contradictionFalsePositives === 0` (0/6 FP!)
    - `suiteB.episodes.every(e => e.valid && e.widgetSubmittable && e.puzzleSolved && e.verdictOutcome === "solved")` (report `partialEpisodes` separately if any!)
    - `suiteC.unredactedLeaks === 0 && suiteC.falseContradictions === 0 && suiteC.vectors.every(v => v.passed)`
- **TDD-Red Tests**: Add the exact GPT-6.3 counterexample in `tests/stress-runner.test.ts` (`0/6` TP + `A7B2` unsubmittable lock) and assert `summary.pass === false`!

### Task 36 — Honest 6-Engine Formal Alignment & Anti-Tautology Fixes (`#08`, `#09`, `#24`, `#25`)
- **`#08` (`verify/step_theater_v2.qnt`, `verify/step_theater_v1.qnt`, `verify/vf.json`)**:
  - Replace the tautological constant `clientSecrets == Set()` with a derived observable state (`clientExposedSecrets` populated only by `accuseSolved`/`accusePartial`/`accuseCold` or a leaky pre-verdict action in `v1`), and add a dedicated failing witness invariant in `step_theater_v1.qnt` + `vf.json` so `invNoPreVerdictLeak` has an independent proven failure witness (not just `invAll`).
- **`#09` (`verify/verify_scoring_sympy.py`)**:
  - Perform real satisfiability checks on each of the 3×3 `(delta_branch × clamp_branch)` cells (distinguishing `FEASIBLE`, `INFEASIBLE`, `UNKNOWN` and failing on `UNKNOWN`), proving exact **7 feasible / 2 infeasible** cells (specifically `delta == -35 && current - 35 >= 100` and `delta == 15 && current + 15 <= 0` are `INFEASIBLE`), with concrete input witnesses for all 7 feasible cells!
- **`#24` (`verify/StepTheater.tla`, `verify/StepTheater.cfg`, `verify/step_theater_v2.qnt`)**:
  - Align `SolvePuzzle` to be a **turn-neutral** action (`turn' = turn`, allowed even when `turn == MaxTurns`!).
  - Align `Accuse` to model `solved`, `partial`, and `cold_case` honestly based on `(correctCulprit, coveredEvidenceCount)` without falsely requiring `verifiedContradictions != {}` for `solved`, and add a reachability witness proving `partial` is reachable!
  - Verify TLC still exhaustively explores all states with deadlock checking ENABLED (NO `-deadlock`).
- **`#25` (`verify/spec.md`, `verify/vf.json`, `verify/test_hypothesis_live.py`, `src/lib/formal-proofs.ts`)**:
  - Honestly split proof claims: Lean 4 proves the numeric scoring kernel (`PROVED_LEAN`), while TypeScript clue-list deduplication (`H5`) is explicitly tagged `FUZZED_ZERO_VIOLATIONS + TESTED_ONLY`; Z3 `v1` CEGIS failure check is added as an explicit `[WITN]` entry in `verify/vf.json`!
  - Expand `verify/test_hypothesis_live.py` to test: `unlockedBefore` vs `unlockedAfter` (H6), aggregated single-turn composure bound `[-35, +15]` (H9), `interjection` generation, and all 3 flagship cases (`last-signal-deck-4`, `velvet-auction`, `midnight-sleeper`).
  - Run `python3 ~/.agents/skills/verification-first/scripts/vf.py run .` to regenerate `verify/verification_report.json` cleanly.

### Task 37 — CI Guardrails, Report Freshness Binding & Docs Sync (`#26`, `#31`, `#32`)
- **`#26` & `#31` (`.github/workflows/ci.yml`, `tests/formal-proofs.test.ts`, `scripts/check-verify-freshness.ts`, `src/lib/formal-proofs.ts`, `src/components/TheaterMarquee.tsx`)**:
  - Fix `.github/workflows/ci.yml`:
    - Add forbidden-token check (`grep -rnE "sorry|axiom|-deadlock" verify/` fails CI).
    - Replace `pnpm test -- tests/formal-proofs.test.ts` (which ran all 211 tests twice!) with `pnpm exec vitest run tests/formal-proofs.test.ts`.
    - Add a deterministic verification-manifest hash check (`verify/vf-sources.sha256` or `scripts/check-verify-freshness.ts` checked by CI): hashes all formal spec/proof files in `verify/` so any PR editing `.tla`/`.qnt`/`.lean`/`.py` without re-running `vf.py run .` and refreshing the manifest FAILS CI!
  - Remove hardcoded year `2027` in `tests/formal-proofs.test.ts` (validate proper ISO-8601 timestamp instead) and test cross-year valid dates + invalid dates.
  - Add batch/date qualifiers to `TheaterMarquee.tsx` proof strip so judges know the exact verified benchmark snapshot.
- **`#32` (`docs/SPEC.md`, `docs/DESIGN.md`)**:
  - Sync all 3 flagship cases (`last-signal-deck-4`, `velvet-auction`, `midnight-sleeper`) and `train_noir` theme across `docs/SPEC.md` and `docs/DESIGN.md`, with a regression test asserting docs stay synced with `listFlagshipSummaries()`.

---

## Final Verification Gate (Mandatory)

```bash
export PATH="$HOME/.elan/bin:$HOME/.cargo/bin:$HOME/.local/bin:/opt/homebrew/bin:$PATH"
(grep -rnE "sorry|axiom|-deadlock" verify/ && exit 1 || echo "VERIFY_CLEAN")
python3 ~/.agents/skills/verification-first/scripts/vf.py run .
pnpm typecheck && pnpm test && pnpm build
pnpm tsx scripts/bench-step5.ts --mock --case all --include-forge
pnpm stress:step5 -- --mock
```
