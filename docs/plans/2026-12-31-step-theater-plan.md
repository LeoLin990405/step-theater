# Step Theater Implementation Plan

> **For agentic workers:** Execute this plan task-by-task in order. Each task ends with passing tests and a clean git commit. Check off steps (`- [x]`) as you go.

**Goal:** Build and verify **Step Theater**, a structured-state interactive mystery web theater powered by Step 5 (`step-5`), featuring 2 flagship cases, a tactile Clue Ledger with Contradiction Flash choreography, inline puzzles, 1-sentence Episode Forge, and a 15-turn Step 5 continuity benchmark.

**Architecture:** Single-package Next.js 16 (App Router) + React 19 + TypeScript + Tailwind CSS v4 app with Zod v4 runtime schemas, native-`fetch` Step 5 OpenAI-compatible client with 3-layer structured output guard, server-only `hiddenTruth` (flagship modules + AES-256-GCM sealed `caseToken` for forged cases), and deterministic offline Vitest suite.

**Tech Stack:** Next.js 16, React 19, TypeScript (strict), Tailwind CSS v4, Zod v4, Vitest, Web Audio API, native `fetch`.

**Spec:** `docs/SPEC.md` and `docs/DESIGN.md` (read both before implementing any task).

## Global Constraints

- Node.js `>= 22`, pnpm package manager, zero external database, zero heavy LLM SDKs.
- `STEPFUN_API_KEY` stays server-side only; NEVER prefix with `NEXT_PUBLIC_` or commit `.env`.
- `hiddenTruth`, `suspect.secretTruth`, `suspect.motive`, `clue.contradicts`, and `puzzle.solution` MUST NEVER appear in any client API payload prior to final verdict.
- `pnpm typecheck`, `pnpm test`, and `pnpm build` MUST pass 100% offline with zero network calls and zero API spend.
- Visual design MUST follow `docs/DESIGN.md` palette (`#12151C`, `#1A1F29`, `#EAE4D7`, `#E5A93B`, `#C94038`) and typography (`Fraunces`, `IBM Plex Sans`, `IBM Plex Mono`); no chat-bubble layout and no generic ALL-CAPS eyebrows.

## Review Focus

The 5 highest-risk failure modes implied by the spec that MUST be pinned by automated tests:

1. **Secret Leakage to Client**: Any response from `/api/cases`, `/api/cases/[id]`, `/api/forge`, `/api/director/turn`, or `/api/puzzle/solve` accidentally serializing `hiddenTruth`, `secretTruth`, or `puzzle.solution` — pinned in Task 2 (`projectPublicCase` deep-key assertion) and Task 4 (API route contract tests).
2. **Step 5 Hallucinated IDs & Duplicate Contradictions**: Model emits a non-existent `clueId`, invalid `speakerId`, out-of-range composure delta (`-200`), or re-triggers an already verified contradiction — pinned in Task 2 (`continuity-guard.test.ts`).
3. **Malformed JSON / Schema Rejection from Step 5**: Model returns markdown-fenced JSON, invalid schema, or endpoint rejects strict `json_schema` — pinned in Task 3 (`stepfun-client.test.ts` testing 1-shot repair retry + `json_object` fallback + non-corrupting failure).
4. **Tampered or Corrupted `caseToken` on Stateless Serverless Calls**: Client modifies or truncates an encrypted forged `caseToken` — pinned in Task 2 (`sealed-token.test.ts` rejecting tamper with typed error) and Task 4 (400 response without stack leak).
5. **Turn-Limit & Empty/Abusive Input Edge Cases**: Player submits blank action, >500-char prompt injection, acts after `turn >= maxTurns` or after verdict is already finalized, or submits a 3-char Forge premise — pinned in Task 4 (`api-routes.test.ts`) and Task 7 (`forge.test.ts`).

---

### Task 1: Project Scaffold, Tooling, and Design Tokens

**Files:**
- Create: `package.json`, `tsconfig.json`, `next.config.ts`, `vitest.config.ts`, `postcss.config.mjs`, `.env.example`
- Create: `src/app/layout.tsx`, `src/app/globals.css`, `src/app/page.tsx`
- Test: `tests/smoke.test.ts`

**Interfaces:**
- Produces: Working Next.js 16 + Tailwind v4 + Vitest + TypeScript strict workspace with `Fraunces`, `IBM Plex Sans`, and `IBM Plex Mono` fonts and all CSS custom properties from `docs/DESIGN.md`.

- [x] **Step 1: Initialize Next.js 16 + TypeScript + Tailwind v4 + Zod v4 + Vitest dependencies**
  - Create `package.json` with scripts: `dev`, `build`, `start`, `typecheck` (`tsc --noEmit`), `test` (`vitest run`), `bench:step5` (`tsx scripts/bench-step5.ts`).
  - Dependencies: `next`, `react`, `react-dom`, `zod`, `lucide-react`.
  - DevDependencies: `typescript`, `@types/node`, `@types/react`, `@types/react-dom`, `tailwindcss`, `@tailwindcss/postcss`, `vitest`, `tsx`.
  - Run `pnpm install`.
- [x] **Step 2: Configure `tsconfig.json` (`strict: true`, `@/*` -> `./src/*`), `next.config.ts`, `vitest.config.ts`, `postcss.config.mjs`, and `.env.example`**
- [x] **Step 3: Implement `src/app/layout.tsx` and `src/app/globals.css` with exact `docs/DESIGN.md` tokens & Google Fonts**
  - Load `Fraunces`, `IBM_Plex_Sans`, `IBM_Plex_Mono` via `next/font/google`.
  - Define `--stage-ink`, `--stage-surface`, `--stage-line`, `--dossier-paper`, `--dossier-ink`, `--amber-spot`, `--crimson-seal`, `--stage-chalk`, `--muted-chalk` and `prefers-reduced-motion` safeguards.
- [x] **Step 4: Write `tests/smoke.test.ts` verifying environment config helper defaults and run verification**
  - Run: `pnpm typecheck && pnpm test && pnpm build`
  - Expected: All pass with 0 errors.
- [x] **Step 5: Commit**
  - `git add -A && git commit -m "chore: scaffold Next.js 16, Tailwind v4, Vitest, and design tokens"`

---

### Task 2: Typed State Schema, Sealed Case Token, Continuity Guard, and 2 Flagship Cases

**Files:**
- Create: `src/lib/schema.ts`
- Create: `src/lib/sealed-token.ts`
- Create: `src/lib/continuity-guard.ts`
- Create: `src/cases/last-signal-deck-4.ts`
- Create: `src/cases/velvet-auction.ts`
- Create: `src/cases/index.ts`
- Test: `tests/schema-and-projection.test.ts`, `tests/sealed-token.test.ts`, `tests/continuity-guard.test.ts`

**Interfaces:**
- Produces:
  - `src/lib/schema.ts`: `CaseBlueprintSchema`, `PublicCaseViewSchema`, `StageBeatSchema`, `SessionLedgerSchema`, `AccusationResultSchema`, `projectPublicCase(bp, unlockedClueIds)`, `createInitialLedger(bp, sessionId, caseToken?)`, and JSON Schema export `STAGE_BEAT_JSON_SCHEMA` / `CASE_BLUEPRINT_JSON_SCHEMA` (strict OpenAI-compatible JSON Schema with `additionalProperties: false`).
  - `src/lib/sealed-token.ts`: `sealBlueprint(bp: CaseBlueprint): string`, `unsealBlueprint(token: string): CaseBlueprint` (AES-256-GCM with random IV + auth tag).
  - `src/lib/continuity-guard.ts`: `applyContinuityGuard(bp, ledger, rawBeat, playerAction, presentedClueId?) -> { sanitizedBeat, nextLedger, violations }`.
  - `src/cases/index.ts`: `FLAGSHIP_CASES`, `getFlagshipCase(id)`, `listFlagshipSummaries()`.

- [x] **Step 1: Write failing tests in `tests/schema-and-projection.test.ts`, `tests/sealed-token.test.ts`, and `tests/continuity-guard.test.ts`**
  - Cover Review Focus #1 (assert JSON stringified `projectPublicCase` never contains `secretTruth`, `hiddenTruth`, `culpritId`, `puzzle.solution`, or locked clue summaries).
  - Cover Review Focus #2 (hallucinated `clueId`, invalid `speakerId`, duplicate `contradictionId`, composure delta `-200` clamped to `-35` and composure `[0, 100]`, empty choices synthesized).
  - Cover Review Focus #4 (tampered ciphertext / invalid base64 / wrong secret throws `InvalidCaseTokenError`).
  - Validate both flagship cases pass `CaseBlueprintSchema.parse(...)` and every referenced `suspectId` / `clueId` in `hiddenTruth` and `puzzle` exists.
- [x] **Step 2: Run `pnpm test` to verify tests fail**
- [x] **Step 3: Implement `src/lib/schema.ts`, `src/lib/sealed-token.ts`, `src/lib/continuity-guard.ts`, and both flagship cases (`src/cases/last-signal-deck-4.ts`, `src/cases/velvet-auction.ts`, `src/cases/index.ts`)**
  - Author rich, atmospheric English prose matching `docs/DESIGN.md` Section 5 for both cases (3 distinct suspects, 6 clues each, 2 key contradictions, 1 solvable inline puzzle).
- [x] **Step 4: Run `pnpm typecheck && pnpm test`**
  - Expected: All tests pass.
- [x] **Step 5: Commit**
  - `git add -A && git commit -m "feat: add typed state schema, sealed token, continuity guard, and 2 flagship cases"`

---

### Task 3: Step 5 Client (3-Layer Guard) + Deterministic Mock Director

**Files:**
- Create: `src/lib/config.ts`
- Create: `src/lib/stepfun-prompts.ts`
- Create: `src/lib/stepfun-client.ts`
- Create: `src/lib/mock-director.ts`
- Test: `tests/stepfun-client.test.ts`, `tests/mock-director.test.ts`

**Interfaces:**
- Consumes: `src/lib/schema.ts`, `src/lib/continuity-guard.ts`.
- Produces:
  - `src/lib/config.ts`: `getRuntimeConfig()` reading `STEPFUN_API_KEY`, `STEPFUN_BASE_URL`, `STEPFUN_MODEL`, `STEP_THEATER_ALLOW_MOCK`.
  - `src/lib/stepfun-client.ts`: `callStep5Structured<T>({ schema, jsonSchemaName, jsonSchema, messages, temperature, fetchImpl? }) -> { data: T, repaired: boolean, usage, latencyMs }`.
  - `src/lib/stepfun-prompts.ts`: `buildTurnMessages(bp, ledger, input)`, `buildAccusationMessages(bp, ledger, accusation)`, `buildForgeMessages(premise)`.
  - `src/lib/mock-director.ts`: `runMockTurn(bp, ledger, input)`, `runMockAccusation(bp, ledger, accusation)`, `runMockForge(premise)` (deterministic offline engine for CI tests and mock demo mode).

- [x] **Step 1: Write failing tests in `tests/stepfun-client.test.ts` and `tests/mock-director.test.ts`**
  - Cover Review Focus #3 using an injected mock `fetchImpl`:
    - Valid first-pass `json_schema` response succeeds with `repaired: false`.
    - Malformed/fenced JSON triggers exactly 1 repair retry with Zod error message and succeeds with `repaired: true`.
    - HTTP 400 `response_format` error falls back once to `json_object`.
    - Double failure returns typed `Step5SchemaError` without throwing unhandled exceptions.
  - Test `runMockTurn` detects real contradictions when matching suspect + clue are presented and does NOT fire false positives on unrelated clues.
- [x] **Step 2: Run `pnpm test` to verify tests fail**
- [x] **Step 3: Implement `config.ts`, `stepfun-prompts.ts`, `stepfun-client.ts`, and `mock-director.ts`**
- [x] **Step 4: Run `pnpm typecheck && pnpm test`**
  - Expected: All tests pass offline.
- [x] **Step 5: Commit**
  - `git add -A && git commit -m "feat: add Step 5 structured-output client with 3-layer guard and offline mock director"`

---

### Task 4: Server API Routes (`/api/health`, `/api/cases`, `/api/director/turn`, `/api/puzzle/solve`, `/api/director/accuse`)

**Files:**
- Create: `src/lib/resolve-case.ts`
- Create: `src/app/api/health/route.ts`
- Create: `src/app/api/cases/route.ts`
- Create: `src/app/api/cases/[id]/route.ts`
- Create: `src/app/api/director/turn/route.ts`
- Create: `src/app/api/puzzle/solve/route.ts`
- Create: `src/app/api/director/accuse/route.ts`
- Test: `tests/api-routes.test.ts`

**Interfaces:**
- Consumes: `src/cases/index.ts`, `src/lib/sealed-token.ts`, `src/lib/stepfun-client.ts`, `src/lib/mock-director.ts`, `src/lib/continuity-guard.ts`.
- Produces: Next.js Route Handlers conforming verbatim to `docs/SPEC.md` Section 6.

- [x] **Step 1: Write failing tests in `tests/api-routes.test.ts`**
  - Test `/api/health` returns `{ ok: true, mode, model, baseUrlHost }` and never includes API key.
  - Test `/api/cases` and `/api/cases/last-signal-deck-4` return stripped `PublicCaseView` (Review Focus #1).
  - Test `/api/director/turn` rejects empty action, >500-char action, tampered `caseToken` (400), and post-verdict / over-maxTurns action (409) (Review Focus #4 & #5).
  - Test `/api/puzzle/solve` unlocks the reward clue on exact match (`0214`) and returns `solved: false` without leaking solution on wrong code.
  - Test `/api/director/accuse` grades correct vs. wrong culprit and reveals `hiddenTruth` ONLY in the post-verdict payload.
- [x] **Step 2: Run `pnpm test` to verify tests fail**
- [x] **Step 3: Implement `resolve-case.ts` and all 6 route handlers**
- [x] **Step 4: Run `pnpm typecheck && pnpm test`**
  - Expected: All pass.
- [x] **Step 5: Commit**
  - `git add -A && git commit -m "feat: add director, puzzle, accusation, and case API routes"`

---

### Task 5: Landing Marquee (`/`), Playbill SVG Posters, and Episode Forge Bar

**Files:**
- Create: `src/components/PlaybillPoster.tsx`
- Create: `src/components/EpisodeForgeBar.tsx`
- Create: `src/components/EngineBadge.tsx`
- Modify: `src/app/page.tsx`
- Test: `tests/components-smoke.test.ts`

**Interfaces:**
- Consumes: `GET /api/cases`, `GET /api/health`, `POST /api/forge`, `src/lib/storage.ts`.
- Produces: Instant-play Theater Marquee landing screen matching `docs/DESIGN.md` Section 3A.

- [ ] **Step 1: Implement `src/lib/storage.ts` (typed `localStorage` session persistence + safe corrupt-JSON recovery)**
- [ ] **Step 2: Implement `PlaybillPoster.tsx` (custom atmospheric vector posters for `maritime_noir`, `gallery_noir`, and `custom_noir`), `EngineBadge.tsx` (`Live · Step 5` vs `Offline Demo`), and `EpisodeForgeBar.tsx` (1-sentence input + 3 clickable premise sparks + loading state)**
- [ ] **Step 3: Implement `src/app/page.tsx` with immediate "Enter Stage" flow (clicking creates/resumes session and routes to `/play/[sessionId]`)**
- [ ] **Step 4: Run `pnpm typecheck && pnpm test && pnpm build`**
  - Expected: Clean production build with zero warnings/errors.
- [ ] **Step 5: Commit**
  - `git add -A && git commit -m "feat: build Theater Marquee landing page with SVG playbills and forge bar"`

---

### Task 6: Live Stage Viewport, Evidence Ledger, Contradiction Flash, Inline Puzzles, and Verdict Curtain

**Files:**
- Create: `src/lib/stage-audio.ts`
- Create: `src/components/StageViewport.tsx` (generative SVG mood backdrop + suspect composure header + playscript dialogue + crimson Contradiction Flash stamp)
- Create: `src/components/EvidenceLedger.tsx` (ivory archival Clue Slips with click-to-present, Suspect Statements tab, Verified Contradictions log)
- Create: `src/components/InlinePuzzleCard.tsx` (`code_lock` 4-digit dial + `switch_board` 3-breaker toggle)
- Create: `src/components/AccusationModal.tsx` & `src/components/VerdictPlaybill.tsx`
- Create: `src/components/StageShell.tsx` (62/38 split desktop layout + mobile bottom-sheet ledger + action bar with selected clue pill)
- Create: `src/app/play/[sessionId]/page.tsx`

**Interfaces:**
- Consumes: `POST /api/director/turn`, `POST /api/puzzle/solve`, `POST /api/director/accuse`, `src/lib/storage.ts`, `src/lib/stage-audio.ts`.
- Produces: Complete playable theater experience at `/play/[sessionId]`.

- [ ] **Step 1: Implement `src/lib/stage-audio.ts` (Web Audio synthesizer respecting mute + `prefers-reduced-motion`)**
- [ ] **Step 2: Implement `StageViewport.tsx`, `EvidenceLedger.tsx`, `InlinePuzzleCard.tsx`, `AccusationModal.tsx`, and `VerdictPlaybill.tsx`**
  - Enforce `docs/DESIGN.md` typography (`Fraunces` playscript <= 66ch, `IBM Plex Sans` controls, `IBM Plex Mono` timestamps/dials).
  - Ensure single orchestrated Contradiction Flash (`280ms` crimson wax-seal) when `beat.contradictionVerified` fires.
  - Ensure full keyboard accessibility (focus rings, Escape closes modal, Enter submits action).
- [ ] **Step 3: Assemble `StageShell.tsx` and `/play/[sessionId]/page.tsx`**
  - Include recoverable error banner if `/api/director/turn` returns `retryable: true` without losing user's typed input or ledger state.
- [ ] **Step 4: Run `pnpm typecheck && pnpm test && pnpm build`**
  - Expected: Clean build and passing tests.
- [ ] **Step 5: Commit**
  - `git add -A && git commit -m "feat: implement live stage, evidence ledger, contradiction flash, puzzles, and verdict curtain"`

---

### Task 7: Episode Forge Endpoint (`/api/forge`) & Structural Blueprint Validator

**Files:**
- Create: `src/lib/validate-blueprint.ts`
- Create: `src/app/api/forge/route.ts`
- Test: `tests/forge.test.ts`

**Interfaces:**
- Consumes: `src/lib/schema.ts`, `src/lib/sealed-token.ts`, `src/lib/stepfun-client.ts`, `src/lib/mock-director.ts`.
- Produces: `POST /api/forge` returning `{ ok: true, caseView, caseToken }` after validating referential integrity (exactly 3 suspects, culprit in suspects, >= 2 initial clues, puzzle unlocks an existing locked clue, contradictions reference valid suspect & clue IDs).

- [ ] **Step 1: Write failing tests in `tests/forge.test.ts`**
  - Cover Review Focus #5 (rejects <10-char or >240-char premise with 400).
  - Test `validateBlueprintIntegrity` catches dangling `culpritId`, missing `unlocksClueId`, or zero initial clues.
  - Test `POST /api/forge` in mock mode produces a valid `caseToken` that can immediately drive `/api/director/turn` and `/api/director/accuse` with zero secret leakage.
- [ ] **Step 2: Run `pnpm test` to verify tests fail**
- [ ] **Step 3: Implement `src/lib/validate-blueprint.ts` and `src/app/api/forge/route.ts`**
- [ ] **Step 4: Run `pnpm typecheck && pnpm test && pnpm build`**
- [ ] **Step 5: Commit**
  - `git add -A && git commit -m "feat: add 1-sentence Episode Forge API with blueprint integrity validator"`

---

### Task 8: 15-Turn Step 5 Continuity Benchmark & Production Verification Gate

**Files:**
- Create: `scripts/bench-step5.ts`
- Modify: `README.md` (document live setup, env vars, architecture diagram, and benchmark results placeholder)
- Test: `tests/bench-runner.test.ts`

**Interfaces:**
- Consumes: `src/cases/last-signal-deck-4.ts`, `src/lib/stepfun-client.ts`, `src/lib/continuity-guard.ts`, `src/lib/mock-director.ts`.
- Produces: `pnpm bench:step5` CLI script writing `docs/benchmarks/step5-15turn-report.md` (plus `--mock` flag for offline CI self-test).

- [ ] **Step 1: Write `tests/bench-runner.test.ts` exercising the 15-turn script in `--mock` mode and asserting report metrics calculation**
- [ ] **Step 2: Implement `scripts/bench-step5.ts` supporting both live `step-5` and `--mock` dry-run**
- [ ] **Step 3: Update `README.md` with clear quickstart, screenshots/architecture overview, and Step 5 integration details**
- [ ] **Step 4: Run full offline quality gate**
  - Run: `pnpm typecheck && pnpm test && pnpm build && pnpm tsx scripts/bench-step5.ts --mock`
  - Expected: All pass with 0 errors.
- [ ] **Step 5: Commit**
  - `git add -A && git commit -m "feat: add 15-turn Step 5 continuity benchmark harness and finalize docs"`
