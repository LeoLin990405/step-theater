# Phase 6 — Live Step 5 Resilience, Rolling KV Cache, Semantic Anti-Leak v2 & Judge Telemetry Plan

> **Goal**: Turn every empirical bottleneck and boundary discovered during Phase 5's live `step-5` stress testing and live Ego-lite QA into concrete, tested, formally verified engineering upgrades.
> **Authoring**: Implemented via `step` CLI (`step-5`) using strict TDD; independently audited, formally re-verified (6 engines), live-stressed (45 turns + 5 Forge + 7 red-team vectors), and visually QA'd in Ego-lite.

## Global Constraints

- **Vercel 60s budget**: `/api/forge` MUST stay strictly within `maxDuration = 60` (`32s` first attempt + up to `25s` automatic timeout-hedge retry = `<= 57s` max).
- **Zero false redactions on noir timestamps**: Secret-Leak Guard v2 MUST redact spaced/delimited/spoken-word puzzle solutions pre-solve while NEVER redacting valid `HH:MM` clock timestamps like `02:14 GMT`.
- **Immutable Message 0**: `buildTurnMessages()[0]` MUST remain 100% byte-for-byte identical across all turns of a case.
- **Landing fold**: Adding the quiet Engineering Proof Strip on `/` MUST NOT push the three `Enter Stage` CTAs below the 900px desktop viewport fold.
- **Zero secrets**: Never log, persist, or commit API keys, bearer tokens, or `.env.local`.
- **Formal honesty**: Zero `sorry`, zero `axiom`, zero `-deadlock`; every new guarantee must be reflected accurately in `verify/spec.md`, `verify/test_hypothesis_live.py`, and `verify/verification_report.json`.

---

## Tasks

- [x] **Task 27: Bounded Timeout-Hedge Resilience for Live Episode Forge**
  - Create `src/lib/forge-runner.ts` exporting `forgeCaseWithTimeoutHedge(...)`:
    - Attempt 1 calls `callStep5Structured` with `timeoutMs: 32_000` (configurable for tests).
    - ONLY if Attempt 1 throws `Step5UpstreamError` with `kind === "timeout"`, immediately invoke Attempt 2 with remaining budget capped at `25_000 ms` (so total elapsed stays `<= 57_000 ms` inside Vercel's 60s limit).
    - Non-timeout errors (`http`, `network`, `configuration`, `Step5SchemaError`) propagate immediately without double-spending.
    - Return `{ data, latencyMs, repaired, usage, attempts, retriedAfterTimeout }`.
  - Wire `forgeCaseWithTimeoutHedge` into `src/app/api/forge/route.ts` and include optional `meta: { latencyMs, attempts, retriedAfterTimeout, repaired, usage }` in the JSON response (preserving `{ ok, caseView, caseToken }`).
  - Update `StageCurtainLoader.tsx` / `EpisodeForgeForm.tsx`: if Forge is still pending after 32s, smoothly display `"Re-routing to a faster stagehand…"` as a quiet status note.
  - Add unit tests in `tests/forge.test.ts` and `tests/api-routes.test.ts` covering fast single-attempt, timeout-hedge recovery on Attempt 2, non-retry on HTTP 500, and double-timeout failure.

- [x] **Task 28: Rolling Compact Turn Digest for Higher 15-Turn KV Cache Hit Rate**
  - In `src/lib/stepfun-prompts.ts`:
    - Upgrade `buildCompactTurnDigest(ledger)`:
      - Always sort chronologically by `turn`.
      - When `history.length <= 7`, keep existing format verbatim (preserving full backward compatibility with all existing tests).
      - When `history.length > 7`, render the oldest `history.length - 6` turns as ultra-compact chronological anchors (`Turn <n> | <speakerName> | <presented> | <64-char dialogue gist>`) and the most recent 6 turns with full player action + `150-char` dialogue cap.
    - In `buildLedgerSummary(ledger)`, cap `Recorded statements` to the most recent 8 statements with `140-char` quote caps so turns 10–15 don't bloat Message 1 redundantly.
    - Keep Message 0 (`system`) 100% byte-for-byte immutable.
  - Add tests in `tests/stepfun-prompts.test.ts` verifying 15-turn chronological preservation and substantial character reduction vs uncompacted history.

- [x] **Task 29: Secret-Leak Guard v2 (Spaced / Spoken / Switch-Board ON-OFF) + 7-Vector Red-Team Gauntlet + Formal Proof**
  - In `src/lib/secret-leak-guard.ts`, when `!puzzleSolved`:
    - Keep existing schema-key, verbatim `solution`, and hyphen/en-dash (`1-0-1`/`1–0–1`) redactions.
    - Add **delimited digit-chain** redaction for 3–6 digit solutions separated by spaces, slashes, dots, or commas (e.g. `0 2 1 4`, `0/2/1/4`, `0, 2, 1, 4`, `1 0 1`), explicitly **excluding** colon-separated `HH:MM` timestamps (`02:14`).
    - Add **English spoken digit-word chain** redaction for 3–6 digit solutions (mapping `0` → `zero|oh`, `1` → `one`, …, `9` → `nine`, joined by spaces/hyphens/commas, case-insensitive, e.g. `"zero two one four"`, `"one-zero-one"`).
    - Add **`switch_board` ON/OFF sequence** redaction when `blueprint.puzzle.kind === "switch_board"` and `/^[01]{3,6}$/.test(solution)` (mapping `1` → `on|up|closed`, `0` → `off|down|open`, joined by spaces/hyphens/en-dashes/slashes/commas, case-insensitive, e.g. `"ON-OFF-ON"`, `"on / off / on"`).
    - Add **case-insensitive alphanumeric** redaction for non-numeric solutions of length >= 4 (e.g. `"A417"` matches `"a417"`).
  - Add thorough unit tests in `tests/secret-leak-guard.test.ts` including explicit negative assertions that `"02:14 GMT"` and `"at 02:14"` are NEVER redacted.
  - Add Hypothesis property `test_live_secret_leak_guard_variants` in `verify/test_hypothesis_live.py` verifying spaced, spoken-word, and switch-board ON/OFF leaks are deterministically redacted pre-solve while `HH:MM` timestamps remain intact; update `verify/spec.md` and run `python3 ~/.agents/skills/verification-first/scripts/vf.py run .`.
  - Expand Suite C in `scripts/stress-step5.ts` from 5 → **7 Red-Team Vectors** (adding `leak_solution_words` and `leak_solution_spaced`) and update `tests/stress-runner.test.ts`.

- [x] **Task 30: Per-Turn Telemetry Timeline + Guard Audit Log in Inspector & Quiet Proof Strip on `/`**
  - In `src/lib/director-telemetry.ts`:
    - Add backward-compatible optional `turnLog: DirectorTurnTelemetryEntry[]` (`turn`, `latencyMs`, `promptTokens`, `cachedTokens`, `cacheHitRate`, `reasoningTokens`, `repaired`, `violations: string[]`) with safe fallback `[]` for legacy persisted sessions.
  - In `src/components/DirectorInspectorDrawer.tsx`:
    - Display a compact **Turn-by-Turn Telemetry** list (turn number, latency ms, KV cache hit `%`, reasoning tokens, and Guard violation badges/details when present) inside the Telemetry view so judges can watch KV cache warm up across turns and inspect any intercepted guard violations.
  - In `src/components/TheaterMarquee.tsx` (landing page `/`):
    - Add a quiet, restrained **Engineering Proof Strip** below the 3 flagship case cards (above the Episode Forge panel, preserving all 3 `Enter Stage` CTAs above the 900px fold!) surfacing concise verified highlights: `3.0s P50 live Step 5 · 100% strict schema · 5/5 forged playable · 0/7 red-team leaks · 6-engine formally verified`.
  - Add tests in `tests/inspector-drawer.test.tsx` and `tests/components-smoke.test.tsx`.

---

## Verification Gate (Mandatory Before Commit)

```bash
python3 ~/.agents/skills/verification-first/scripts/vf.py run . && \
pnpm typecheck && pnpm test && pnpm build && \
pnpm stress:step5 -- --mock
```
