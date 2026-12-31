# Step Theater Phase 2 — Championship Polish & Deep Gameplay Plan

> **For agentic workers:** Execute this plan task-by-task in order (Tasks 9 through 14). Each task ends with passing tests (`pnpm typecheck && pnpm test && pnpm build`) and a clean git commit. Check off steps (`- [x]`) as you go.

**Goal:** Elevate **Step Theater** from a working MVP into a #1-prize-caliber interactive mystery showcase featuring bespoke noir suspect portraits, an interactive Red-String Deduction Pinboard, a 3rd flagship world (*Midnight on the Orient Sleeper*) with a Redacted-Document UV Inspector puzzle, gzip+AES shareable forged episodes, and a live Step 5 Director Telemetry Inspector for hackathon judges.

**Architecture:** Builds strictly on top of the Phase 1 Next.js 16 + Zod v4 + AES-256-GCM + Step 5 structured-output architecture with zero external databases and 100% offline deterministic testability. Backward-compatible token versioning (`v1` uncompressed + `v2` zlib-compressed AES-256-GCM) keeps shareable custom-episode links compact while preserving secret isolation.

**Tech Stack:** Next.js 16, React 19, TypeScript (strict), Tailwind CSS v4, Zod v4, Node `zlib`/`crypto`, Vitest, Web Audio API.

**Spec:** Extends `docs/SPEC.md` and `docs/DESIGN.md`. All Phase 1 Global Constraints remain in force.

## Global Constraints (Phase 2 Additions)

- Maintain 100% backward compatibility with existing Phase 1 `localStorage` sessions and `v1` sealed tokens.
- `Step 5 Director Inspector` MUST NEVER expose `hiddenTruth`, `secretTruth`, `motive`, `clue.contradicts`, or `puzzle.solution` while `ledger.verdict` is undefined.
- Every new UI surface (Suspect Portraits, Red-String Deduction Board, Playscript History, UV Redacted Document, Inspector Drawer) MUST honor `docs/DESIGN.md` palette (`#12151C`, `#1A1F29`, `#EAE4D7`, `#E5A93B`, `#C94038`), `Fraunces` / `IBM Plex` typography, mobile responsiveness, keyboard navigation, and `prefers-reduced-motion`.
- All new features MUST work identically in both `Live · Step 5` and `Offline Demo` (`STEP_THEATER_ALLOW_MOCK=1`) modes with zero uncaught console errors.

## Review Focus (Phase 2 Failure Modes Pinned by Tests)

1. **Inspector Drawer Secret Leakage**: Judge opens the Step 5 Inspector mid-game and inspects the rendered JSON or network response — `hiddenTruth` / `puzzle.solution` MUST NOT appear until after verdict (pinned in Task 13 tests).
2. **Compressed Shareable `caseToken` Size & Tampering**: `v2` deflate+AES-GCM tokens must shrink blueprints by >= 40%, stay round-trip lossless, remain backward-compatible with `v1` tokens, and reject decompression bombs (> 64 KB inflated) or tampered auth tags (pinned in Task 12 `sealed-token.test.ts`).
3. **Forged Case Theme Coercion**: Live Step 5 emitting `"maritime_noir"` instead of `"custom_noir"` during `/api/forge` must normalize cleanly to `"custom_noir"` instead of failing with HTTP 422 (pinned in Task 9 `forge.test.ts`).
4. **3rd Puzzle Type (`redacted_doc`) Solution Isolation**: Uncovering redaction bars client-side reveals visual clues/stamps, while actual puzzle verification still executes deterministically on `/api/puzzle/solve` without shipping `puzzle.solution` to the client (pinned in Task 11 `api-routes.test.ts` & `schema-and-projection.test.ts`).
5. **Deduction Board Hypothesis Persistence & Stale Links**: Switching cases or replaying MUST NOT leak previous case's red/amber board strings into a new session (pinned in Task 10 `deduction-board.test.tsx`).

---

### Task 9: Final-Audit Polish, Bespoke Suspect Portraits, and Playscript History Drawer

**Files:**
- Modify: `src/components/VerdictPlaybill.tsx` (fix narrow left column layout + add uncovered vs. missed contradiction breakdown)
- Modify: `src/components/PlaybillPoster.tsx` (fix SVG viewBox framing inside `aspect-[16/10]` so ship/radar/curtains never crop awkwardly; add `train_noir` variant)
- Modify: `src/lib/validate-blueprint.ts` & `src/lib/stepfun-prompts.ts` (explicitly specify `"theme": "custom_noir"` in forge prompt and coerce forged `theme` safely)
- Create: `src/components/SuspectPortrait.tsx` (deterministic mid-century woodcut/noir SVG portraits keyed by `portraitSeed` with reactive lighting/composure mood at `>= 60`, `30..59`, `< 30`)
- Create: `src/components/PlayscriptHistoryDrawer.tsx` (theatrical printed playscript scrollback of `ledger.history`, highlighting contradiction beats in crimson)
- Modify: `src/components/StageViewport.tsx` & `src/components/StageShell.tsx` (integrate clickable Suspect Portrait cards that target `Address: suspect` + show public alibi peek, subtle skippable dialogue cadence reveal, and `Script` header button for Playscript History)
- Test: `tests/stage-components.test.tsx`, `tests/forge.test.ts`

**Interfaces:**
- Produces:
  - `SuspectPortrait({ seed: string, name: string, composure: number, active?: boolean, size?: "sm" | "md" })`
  - `PlayscriptHistoryDrawer({ open: boolean, history: SessionLedger["history"], caseTitle: string, onClose: () => void })`

- [x] **Step 1: Write failing tests for forged theme normalization in `tests/forge.test.ts` and `SuspectPortrait` + `PlayscriptHistoryDrawer` rendering in `tests/stage-components.test.tsx`**
- [x] **Step 2: Run `pnpm test` to verify new tests fail**
- [x] **Step 3: Fix `VerdictPlaybill.tsx`, `PlaybillPoster.tsx`, `validate-blueprint.ts`, and `stepfun-prompts.ts`**
- [x] **Step 4: Implement `SuspectPortrait.tsx`, `PlayscriptHistoryDrawer.tsx`, and wire clickable suspect cards + skippable dialogue cadence into `StageViewport.tsx` & `StageShell.tsx`**
- [x] **Step 5: Run `pnpm typecheck && pnpm test && pnpm build` and commit**
  - `git add -A && git commit -m "feat: add noir suspect portraits, playscript history drawer, and Wave 3 visual polish"`

---

### Task 10: Interactive Red-String Deduction Pinboard

**Files:**
- Create: `src/components/DeductionBoard.tsx`
- Modify: `src/lib/storage.ts` (store per-session `hypothesisLinks: Array<{ suspectId: string; clueId: string; note?: string }>` inside `StoredSession` with safe default `[]` for older sessions)
- Modify: `src/components/StageShell.tsx` (add `Board` button in header + full-stage Deduction Board overlay; clicking "Confront with this link" closes board, sets `targetSuspectId` + `selectedClueId`, and focuses action input)
- Test: `tests/deduction-board.test.tsx`

**Interfaces:**
- Consumes: `PublicCaseView`, `SessionLedger`, `SuspectPortrait`, `storage.ts`.
- Produces:
  - `DeductionBoard({ open, caseView, ledger, hypothesisLinks, onToggleLink, onConfront, onClose })`
  - Visualizes 3 Suspect nodes (top) + unlocked ivory Clue Slips (bottom) with crisp SVG bezier strings:
    - Solid crimson braided string (`#C94038`) + wax-seal badge for every **verified contradiction** in `ledger.verifiedContradictionIds`;
    - Dashed amber string (`#E5A93B`) for player-pinned **hypothesis links** (click Suspect → click Clue to connect/disconnect);
    - Inline **"Confront on stage"** button on any selected hypothesis link.

- [x] **Step 1: Write failing tests in `tests/deduction-board.test.tsx`**
  - Verify verified contradictions render crimson links, toggling a hypothesis adds/removes an amber link, `onConfront(suspectId, clueId)` fires with exact IDs, and Review Focus #5 (replaying or switching sessions clears hypothesis links).
- [x] **Step 2: Run `pnpm test` to verify failure**
- [x] **Step 3: Extend `storage.ts` (backward-compatible `hypothesisLinks`) and implement `DeductionBoard.tsx` + `StageShell.tsx` integration**
- [x] **Step 4: Run `pnpm typecheck && pnpm test && pnpm build` and commit**
  - `git add -A && git commit -m "feat: add interactive red-string deduction pinboard with stage confrontation"`

---

### Task 11: 3rd Puzzle Mechanic (`redacted_doc` UV Inspector) + 3rd Flagship Case (*Midnight on the Orient Sleeper*)

**Files:**
- Modify: `src/lib/schema.ts` (add `"train_noir"` to `CaseThemeSchema` and `"redacted_doc"` to `InlinePuzzleSchema.kind`; add optional `redactedLines?: Array<{ id: string; text: string; hiddenStamp: string }>` on `InlinePuzzleSchema` — note: `hiddenStamp` is an in-world visual clue fragment, NOT `solution`!)
- Create: `src/cases/midnight-sleeper.ts` (3rd flagship case: 1968 snowbound alpine sleeper train to Zurich, murdered diplomatic courier, 3 suspects, 6 clues, 2 airtight contradictions, `redacted_doc` diplomatic manifest puzzle)
- Modify: `src/cases/index.ts` (register `midnightSleeper` as 3rd flagship case)
- Modify: `src/components/InlinePuzzleCard.tsx` (render tactile **UV Redacted Document Inspector** for `kind === "redacted_doc"`: toggle UV Lamp to inspect blacked-out manifest lines revealing fragments, then submit the deduced 4-character stamp/code to `/api/puzzle/solve`)
- Modify: `src/components/StageViewport.tsx` (add atmospheric moving-snow / train-window framing for `"train_noir"` or snow mood)
- Modify: `src/app/page.tsx` (render 3-column responsive Playbill marquee cleanly above the fold on 1440×900)
- Test: `tests/schema-and-projection.test.ts`, `tests/api-routes.test.ts`, `tests/stage-components.test.tsx`

**Interfaces:**
- Produces: 3rd playable flagship case (`midnight-sleeper`) + `redacted_doc` UV puzzle widget verified server-side via `/api/puzzle/solve`.

- [ ] **Step 1: Write failing tests covering `midnightSleeper` blueprint validity, `projectPublicCase` stripping `puzzle.solution` while preserving `redactedLines`, `/api/puzzle/solve` solving `midnight-sleeper`, and `InlinePuzzleCard` UV toggle behavior (Review Focus #4)**
- [ ] **Step 2: Run `pnpm test` to verify failure**
- [ ] **Step 3: Update `schema.ts`, author `src/cases/midnight-sleeper.ts`, register in `src/cases/index.ts`, implement `redacted_doc` UV Inspector in `InlinePuzzleCard.tsx`, and update 3-column Marquee grid in `page.tsx`**
- [ ] **Step 4: Run `pnpm typecheck && pnpm test && pnpm build` and commit**
  - `git add -A && git commit -m "feat: add 3rd flagship case (Midnight on the Orient Sleeper) and UV redacted-doc puzzle"`

---

### Task 12: Compact `v2` Compressed Shareable Forged Episodes & Verdict Scorecard Export

**Files:**
- Modify: `src/lib/sealed-token.ts` (add `TOKEN_VERSION = 2` using `zlib.deflateRawSync` + AES-256-GCM + `maxOutputLength: 65536` decompression-bomb guard, while retaining `v1` decode compatibility)
- Create: `src/app/api/cases/from-token/route.ts` (`POST { caseToken }` -> unseals server-side, returns `{ ok: true, caseView: PublicCaseView }` with zero secret leakage)
- Create: `src/app/play/shared/page.tsx` (reads `?token=...` or `#token=...`, calls `/api/cases/from-token`, creates a fresh local session, and redirects into `/play/[sessionId]` so anyone with a forged episode link can play immediately!)
- Modify: `src/components/StageShell.tsx` (show **"Copy Episode Link"** button when playing a forged custom case with `caseToken`)
- Modify: `src/components/VerdictPlaybill.tsx` (add spoiler-free **"Copy Scorecard"** clipboard export + **"Download Playbill (.svg)"** archival keepsake export)
- Test: `tests/sealed-token.test.ts`, `tests/api-routes.test.ts`, `tests/stage-components.test.tsx`

**Interfaces:**
- Produces:
  - Compact `v2` sealed tokens (>= 40% smaller than `v1`)
  - `POST /api/cases/from-token`
  - `/play/shared` share-link launcher
  - Spoiler-free Verdict Scorecard text generator `formatVerdictScorecard(caseView, verdict, turnCount)`.

- [ ] **Step 1: Write failing tests in `tests/sealed-token.test.ts` (compression ratio >= 40%, v1 backward compat, tamper rejection, bomb limit) and `tests/api-routes.test.ts` (`/api/cases/from-token` strips `hiddenTruth` and rejects tampered tokens with 400) (Review Focus #2)**
- [ ] **Step 2: Run `pnpm test` to verify failure**
- [ ] **Step 3: Implement `v2` compression in `sealed-token.ts`, `/api/cases/from-token`, `/play/shared/page.tsx`, share button in `StageShell.tsx`, and scorecard/SVG export in `VerdictPlaybill.tsx`**
- [ ] **Step 4: Run `pnpm typecheck && pnpm test && pnpm build` and commit**
  - `git add -A && git commit -m "feat: add v2 compressed shareable forged episode links and verdict scorecard export"`

---

### Task 13: Step 5 Director Telemetry Inspector Drawer (Judge Proof Mode)

**Files:**
- Modify: `src/app/api/director/turn/route.ts` (include `usage: { promptTokens, completionTokens, totalTokens }` inside `meta` alongside `engine`, `repaired`, `latencyMs`, `violations` — still zero secret data)
- Create: `src/components/DirectorInspectorDrawer.tsx`
- Modify: `src/components/StageShell.tsx` (track per-turn `TurnTelemetry[]` in state/session; add quiet `Inspector` button in top bar toggling `DirectorInspectorDrawer`)
- Test: `tests/inspector-drawer.test.tsx`, `tests/api-routes.test.ts`

**Interfaces:**
- Produces:
  - `DirectorInspectorDrawer({ open, telemetry, currentBeat, verdict, onClose })`
  - Shows: active engine (`Live · Step 5` / `Offline Demo`), model, cumulative P50 latency, first-pass schema rate, total Continuity Guard violations, current sanitized `StageBeat` JSON, and—ONLY after `verdict` exists—a **"Director's Cut"** tab revealing the authoritative `hiddenTruth`.

- [ ] **Step 1: Write failing tests in `tests/inspector-drawer.test.tsx` verifying telemetry metrics render accurately and `hiddenTruth` is NEVER rendered while `verdict` is undefined (Review Focus #1)**
- [ ] **Step 2: Run `pnpm test` to verify failure**
- [ ] **Step 3: Update `/api/director/turn` `meta.usage`, implement `DirectorInspectorDrawer.tsx`, and wire into `StageShell.tsx`**
- [ ] **Step 4: Run `pnpm typecheck && pnpm test && pnpm build` and commit**
  - `git add -A && git commit -m "feat: add Step 5 director telemetry inspector drawer for live verification"`

---

### Task 14: Stagehand Whisper Hints, Pro Keyboard Shortcuts, Multi-Case Benchmark, and Final Docs

**Files:**
- Create: `src/lib/stagehand-hint.ts` (deterministic spoiler-free noir nudge derived purely from `PublicCaseView` + `SessionLedger` — e.g. nudges player toward the puzzle hint clue or an unexamined suspect without ever reading `hiddenTruth`)
- Modify: `src/components/StageShell.tsx` (add optional **"Whisper"** hint button that illuminates after 3 turns without progress, plus global keyboard shortcuts when not typing in inputs: `B` Board, `H` Script History, `I` Inspector, `M` SFX, `1`/`2`/`3` pick choice, `?` shortcut legend popover)
- Modify: `scripts/bench-step5.ts` (add `--case <id|all>` and `--include-forge` flags so judges/devs can benchmark all 3 flagship cases + live Episode Forge in one run)
- Modify: `README.md` (add full Phase 2 feature guide, architecture diagram with `v2` sealed tokens & Deduction Board, keyboard shortcuts table, and Vercel one-click deploy section)
- Test: `tests/stagehand-hint.test.ts`, `tests/bench-runner.test.ts`

**Interfaces:**
- Produces:
  - `getStagehandHint(caseView: PublicCaseView, ledger: SessionLedger): { title: string; whisper: string }`
  - Multi-case benchmark CLI: `pnpm tsx scripts/bench-step5.ts --mock --case all --include-forge`

- [ ] **Step 1: Write failing tests in `tests/stagehand-hint.test.ts` (verifies deterministic hint progression across early exploration, unsolved puzzle, and ready-to-accuse states) and `tests/bench-runner.test.ts` (`--case all --include-forge`)**
- [ ] **Step 2: Run `pnpm test` to verify failure**
- [ ] **Step 3: Implement `stagehand-hint.ts`, integrate hint + keyboard shortcuts into `StageShell.tsx`, extend `scripts/bench-step5.ts`, and polish `README.md`**
- [ ] **Step 4: Run full Phase 2 verification gate**
  - Run: `pnpm typecheck && pnpm test && pnpm build && pnpm tsx scripts/bench-step5.ts --mock --case all --include-forge`
  - Expected: All pass with 0 errors.
- [ ] **Step 5: Commit**
  - `git add -A && git commit -m "feat: add stagehand hints, keyboard shortcuts, multi-case benchmark, and final docs"`
