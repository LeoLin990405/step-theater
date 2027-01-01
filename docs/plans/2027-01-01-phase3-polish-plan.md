# Step Theater Phase 3 — Production Hardening, Cinematic Craft & Mobile Mastery Plan

> **For agentic workers:** Execute this plan task-by-task in order (Tasks 15 through 18). Each task ends with passing tests (`pnpm typecheck && pnpm test && pnpm build`) and a clean git commit. Check off steps (`- [x]`) as you go.

**Goal:** Harden **Step Theater** for live Step 5 deployment (Vercel 60s duration limits, puzzle-clue guard, compact high-precision Step 5 prompts, GitHub Actions CI) and elevate visual/interactive polish to grand-prize quality (bespoke animated noir stage sets, theatrical loading cues, statement-challenging loop, ambient room-tone audio, responsive 390×844 mobile layout, and dynamic OpenGraph playbill card).

**Architecture:** Extends the existing Next.js 16 + Zod v4 + AES-256-GCM v2 + Step 5 architecture with zero new heavy dependencies and 100% offline deterministic testability.

**Tech Stack:** Next.js 16 (`ImageResponse` for OG card), React 19, TypeScript (strict), Tailwind CSS v4, Zod v4, Vitest, Web Audio API, GitHub Actions.

**Spec:** Extends `docs/SPEC.md` and `docs/DESIGN.md`. All Phase 1 & Phase 2 Global Constraints remain in force.

## Review Focus (Phase 3 Failure Modes Pinned by Tests)

1. **Premature Puzzle-Clue Unlock by Step 5**: Live Step 5 emits `blueprint.puzzle.unlocksClueId` inside `unlockedClueIds` while `ledger.puzzleSolved === false`, bypassing the inline puzzle — pinned in Task 15 (`continuity-guard.test.ts`).
2. **Serverless 10s Timeout on Live Step 5 Forge/Turn**: Deploying to Vercel without `maxDuration = 60` causes `/api/forge` or `/api/director/turn` to 504 mid-generation — pinned in Task 15 (`api-routes.test.ts` verifying exported `maxDuration >= 60`).
3. **Bloated Multi-Turn Prompt Context**: Dumping raw 15-turn `StageBeat` JSON balloons prompt tokens and dilutes Step 5 attention — pinned in Task 15 (`stepfun-prompts.test.ts` verifying compact digest format, explicit unlocked/locked/puzzle-gated clue separation, and zero raw history JSON bloat).
4. **Mobile `390×844` Horizontal Overflow on Deduction Board**: Fixed `min-w-[1080px]` board forces awkward scrolling on phones — pinned in Task 16 (`deduction-board.test.tsx` + live 390×844 Ego-lite check for stacked mobile board view).
5. **Ambient Audio Resource Leak / Autoplay Violation**: Ambient room tone starts before user gesture or leaves active oscillator/noise nodes running after unmount or mute — pinned in Task 17 (`stage-audio.test.ts`).

---

### Task 15: Puzzle-Clue Continuity Guard, Compact High-Craft Step 5 Prompts & Vercel 60s Hardening

**Files:**
- Modify: `src/lib/continuity-guard.ts` (forbid unlocking `blueprint.puzzle.unlocksClueId` while `!ledger.puzzleSolved`; record violation `"unlockedClueIds: puzzle reward <id> cannot unlock before puzzle is solved"` and strip it)
- Modify: `src/lib/stepfun-prompts.ts` (replace raw JSON dump of full `ledger` with a compact, structured prompt: distinct suspect voice guide, `UNLOCKED_CLUES` vs `INVESTIGATION_LOCKED_CLUES` vs `PUZZLE_GATED_CLUE`, `UNVERIFIED_CONTRADICTIONS` table, compact chronological turn digest `Turn N | Action | Presented | Speaker | Line`, and upgraded `buildForgeMessages` supporting all 3 puzzle kinds: `code_lock`, `switch_board`, `redacted_doc`)
- Modify: `src/app/api/director/turn/route.ts`, `src/app/api/director/accuse/route.ts`, `src/app/api/forge/route.ts` (export `export const maxDuration = 60;` so Vercel serverless functions never 504 on live Step 5 calls)
- Create: `vercel.json` (clean headers / function maxDuration config)
- Test: `tests/continuity-guard.test.ts`, `tests/stepfun-prompts.test.ts`, `tests/api-routes.test.ts`

**Interfaces:**
- Produces:
  - `buildCompactTurnDigest(ledger: SessionLedger): string` exported from `src/lib/stepfun-prompts.ts`
  - `maxDuration = 60` exported from `turn/route.ts`, `accuse/route.ts`, and `forge/route.ts`

- [x] **Step 1: Write failing tests for Review Focus #1 (puzzle-clue guard), #2 (`maxDuration === 60`), and #3 (`stepfun-prompts.test.ts` asserting compact digest + clue gating sections + all 3 puzzle kinds in Forge prompt)**
- [x] **Step 2: Run `pnpm test` to verify new tests fail**
- [x] **Step 3: Implement guard update in `continuity-guard.ts`, prompt overhaul in `stepfun-prompts.ts`, `maxDuration = 60` across the 3 AI route handlers, and `vercel.json`**
- [x] **Step 4: Run `pnpm typecheck && pnpm test && pnpm build` and commit**
  - `git add -A && git commit -m "feat: harden puzzle-clue guard, compact Step 5 prompts, and 60s serverless timeouts"`

---

### Task 16: Bespoke Animated Noir Stage Sets, Theatrical Loading Cues & Mobile `390×844` Deduction Board

**Files:**
- Create: `src/components/StageBackdrop.tsx` (bespoke theme-aware animated noir stage SVG backdrops for `maritime_noir`, `gallery_noir`, `train_noir`, `custom_noir`, reacting to `mood` with subtle CSS animations fully disabled under `prefers-reduced-motion`)
- Create: `src/components/StageCurtainLoader.tsx` (cinematic multi-beat progress indicator for live Step 5 turns and Episode Forge: e.g. *"Consulting Step 5 Director → Weighing alibis → Running Continuity Guard"* and *"Drafting cast → Planting clues → Wiring contradictions → Sealing truth ledger"*)
- Modify: `src/components/StageViewport.tsx` (integrate `StageBackdrop` keyed by `theme` + `mood`, pass `theme` prop from `StageShell`)
- Modify: `src/components/EpisodeForgeBar.tsx` & `src/components/StageShell.tsx` (integrate `StageCurtainLoader` during loading states)
- Modify: `src/components/DeductionBoard.tsx` (add responsive stacked mobile board view below `md:` so 390×844 phone users can view crimson contradictions, pin amber hypotheses, and tap **Confront on stage** with zero horizontal scrolling while preserving the full SVG red-string canvas on desktop `md:block`)
- Modify: `src/app/globals.css` (add subtle `stage-sweep` / `snow-drift` / `radar-sweep` keyframes gated behind `@media (prefers-reduced-motion: no-preference)`)
- Test: `tests/stage-components.test.tsx`, `tests/deduction-board.test.tsx`

**Interfaces:**
- Produces:
  - `StageBackdrop({ theme: CaseBlueprint["theme"], mood: StageBeat["mood"] })`
  - `StageCurtainLoader({ mode: "turn" | "forge", active: boolean })`

- [x] **Step 1: Write failing tests verifying `StageBackdrop` renders distinct theme motifs (`data-backdrop-theme`), `StageCurtainLoader` renders staged phase labels when active, and `DeductionBoard` renders both mobile list view and desktop SVG board**
- [x] **Step 2: Run `pnpm test` to verify failure**
- [x] **Step 3: Implement `StageBackdrop.tsx`, `StageCurtainLoader.tsx`, CSS keyframes in `globals.css`, mobile-responsive `DeductionBoard.tsx`, and wire into `StageViewport.tsx`, `StageShell.tsx`, `EpisodeForgeBar.tsx`**
- [x] **Step 4: Run `pnpm typecheck && pnpm test && pnpm build` and commit**
  - `git add -A && git commit -m "feat: add bespoke noir stage backdrops, theatrical loaders, and mobile deduction board"`

---

### Task 17: "Challenge Statement" Cross-Exam Loop & Ambient Procedural Room-Tone Audio

**Files:**
- Modify: `src/components/EvidenceLedger.tsx` (add **"Challenge statement"** button on each pinned statement in the `Statements` tab, calling `onChallengeStatement(statement)`)
- Modify: `src/components/StageShell.tsx` (wire `onChallengeStatement` to set `targetSuspectId = statement.suspectId`, prefill `"On Turn XX you stated: \"...\" — reconcile that with the evidence."`, focus textarea, and highlight the Clues tab cue; wire ambient room tone start/stop to `sfxEnabled` + `caseView.theme`)
- Modify: `src/lib/stage-audio.ts` (add optional low-volume procedural ambient room tone `setAmbientTheme(theme)` using filtered Web Audio noise/hum tailored to `maritime_noir`, `gallery_noir`, `train_noir`, `custom_noir`, strictly muted until user toggles SFX on, cleanly torn down on mute and `dispose()`)
- Test: `tests/stage-components.test.tsx`, `tests/stage-audio.test.ts`

**Interfaces:**
- Produces:
  - `EvidenceLedger` optional prop `onChallengeStatement?: (statement: SessionLedger["statements"][number]) => void`
  - `StageAudio.setAmbientTheme(theme: CaseBlueprint["theme"]): void`

- [x] **Step 1: Write failing tests in `tests/stage-components.test.tsx` (clicking "Challenge statement" invokes callback with exact suspectId + quote) and `tests/stage-audio.test.ts` (Review Focus #5: ambient tone stays silent when disabled, starts on enable, cleans up on mute/dispose)**
- [x] **Step 2: Run `pnpm test` to verify failure**
- [x] **Step 3: Implement `onChallengeStatement` in `EvidenceLedger.tsx` + `StageShell.tsx` and ambient room-tone engine in `stage-audio.ts`**
- [x] **Step 4: Run `pnpm typecheck && pnpm test && pnpm build` and commit**
  - `git add -A && git commit -m "feat: add statement challenge cross-exam loop and procedural noir ambient audio"`

---

### Task 18: Dynamic Noir OpenGraph Playbill Card, Judge Quick-Guide Modal & GitHub Actions CI

**Files:**
- Create: `src/app/opengraph-image.tsx` & `src/app/twitter-image.tsx` (Next.js App Router `ImageResponse` generating a 1200×630 Mid-Century Cinema Noir Playbill preview card for X & Discord link unfurls — zero external fonts/network fetch required during build)
- Create: `src/components/JudgeGuideModal.tsx` (concise 3-step visual walkthrough modal opened via a quiet **"How to play"** button on `/` header: *1. Question & Pin Evidence → 2. Catch Lies & Solve Mechanisms → 3. Open Red-String Board (`B`) & Step 5 Inspector (`I`) → Accuse*)
- Modify: `src/app/page.tsx` & `src/app/layout.tsx` (wire `JudgeGuideModal` on `/` header and add clean OpenGraph/Twitter metadata)
- Create: `.github/workflows/ci.yml` (runs `pnpm install --frozen-lockfile`, `pnpm typecheck`, `pnpm test`, `pnpm build`, and `pnpm tsx scripts/bench-step5.ts --mock --case all --include-forge` on Node 22 for every push & PR)
- Modify: `README.md` (add CI status badge and Phase 3 highlights)
- Test: `tests/components-smoke.test.tsx`

**Interfaces:**
- Produces:
  - Dynamic `/opengraph-image` and `/twitter-image` 1200×630 PNG routes
  - `JudgeGuideModal({ open, onClose })`
  - `.github/workflows/ci.yml`

- [ ] **Step 1: Write failing test in `tests/components-smoke.test.tsx` verifying `JudgeGuideModal` opens/closes cleanly and covers the 3-step loop + Inspector tip**
- [ ] **Step 2: Run `pnpm test` to verify failure**
- [ ] **Step 3: Implement `opengraph-image.tsx`, `twitter-image.tsx`, `JudgeGuideModal.tsx`, wire into `page.tsx` & `layout.tsx`, create `.github/workflows/ci.yml`, and update `README.md`**
- [ ] **Step 4: Run full Phase 3 verification gate**
  - Run: `pnpm typecheck && pnpm test && pnpm build && pnpm tsx scripts/bench-step5.ts --mock --case all --include-forge`
  - Expected: All pass with 0 errors.
- [ ] **Step 5: Commit**
  - `git add -A && git commit -m "feat: add dynamic noir OpenGraph playbill, judge guide modal, and GitHub Actions CI"`
