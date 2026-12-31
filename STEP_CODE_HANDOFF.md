# Step Code Desktop 执行与联审手册 (`STEP_CODE_HANDOFF.md`)

这份文档用来把 `step-theater` 的开发任务**分 3 个波次（Wave）**交给 **Step Code Desktop** 执行。每个 Wave 完成后停下来，让我（Antigravity）来做代码审查、架构核验和实机浏览器验收，确认无问题再进下一个 Wave。

---

## 开始前准备（1 分钟）

1. 打开 **Step Code Desktop**，打开目录：`/Users/leo/.gemini/antigravity/scratch/step-theater`
2. 确认模型选择为 **Step 5**（先用你自己的 Step Plan 套餐额度即可，等黑客松 \$50 额度批下来再切国际站 Key 也完全无缝）。
3. 复制 `.env.example` 为 `.env.local`（等 Wave 1 建好后填入 `STEPFUN_API_KEY` 与 `STEPFUN_BASE_URL`）。

---

## Wave 1 Prompt（复制到 Step Code Desktop：地基 + 核心引擎 + 离线单测）

> Read `AGENTS.md`, `docs/SPEC.md`, `docs/DESIGN.md`, and `docs/plans/2026-12-31-step-theater-plan.md` first.
>
> Implement **Task 1, Task 2, and Task 3** strictly following the plan and TDD workflow:
> - Task 1: Next.js 16 + React 19 + Tailwind v4 + Zod v4 + Vitest scaffold + exact `docs/DESIGN.md` color/font tokens.
> - Task 2: Typed State Schema (`src/lib/schema.ts`), AES-256-GCM sealed token (`src/lib/sealed-token.ts`), Continuity Guard (`src/lib/continuity-guard.ts`), and both flagship cases (`last-signal-deck-4`, `velvet-auction`) with full unit tests covering Review Focus #1, #2, and #4.
> - Task 3: Native-`fetch` Step 5 client (`src/lib/stepfun-client.ts`) with 3-layer structured output guard + deterministic offline Mock Director (`src/lib/mock-director.ts`) + tests covering Review Focus #3.
>
> Stop after Task 3. Run `pnpm typecheck && pnpm test && pnpm build` and report exact command results and git commit hashes. Do NOT start Task 4 yet.

---

## Wave 2 Prompt（Wave 1 验收通过后复制到 Step Code Desktop：API + 剧场前端全链路）

> Continue from `docs/plans/2026-12-31-step-theater-plan.md`.
>
> Implement **Task 4, Task 5, and Task 6**:
> - Task 4: All API routes (`/api/health`, `/api/cases`, `/api/cases/[id]`, `/api/director/turn`, `/api/puzzle/solve`, `/api/director/accuse`) with tests covering Review Focus #1, #4, #5.
> - Task 5: Theater Marquee landing page (`/`) with custom SVG playbill posters, engine status badge, and Episode Forge bar.
> - Task 6: Live Stage (`/play/[sessionId]`) with 62/38 split Stage + Evidence Ledger, tactile ivory Clue Slips, single orchestrated Crimson Contradiction Flash, inline puzzles (`code_lock` & `switch_board`), Web Audio stage synthesizer, Accusation Modal, and Verdict Playbill.
>
> Follow `docs/DESIGN.md` strictly (Mid-Century Cinema Dossier aesthetic, Fraunces + IBM Plex typography, no chat-bubble UI, no ALL-CAPS eyebrows).
> Stop after Task 6. Run `pnpm typecheck && pnpm test && pnpm build` and report results.

---

## Wave 3 Prompt（Wave 2 验收通过后复制到 Step Code Desktop：一句话生成剧集 + 15 轮实测基准）

> Continue from `docs/plans/2026-12-31-step-theater-plan.md`.
>
> Implement **Task 7 and Task 8**:
> - Task 7: `POST /api/forge` + `src/lib/validate-blueprint.ts` + tests covering malformed premises and referential integrity.
> - Task 8: `scripts/bench-step5.ts` (`pnpm bench:step5` + `--mock` dry-run) writing `docs/benchmarks/step5-15turn-report.md`, plus updated `README.md`.
>
> Stop after Task 8. Run `pnpm typecheck && pnpm test && pnpm build && pnpm tsx scripts/bench-step5.ts --mock` and report results.

---

## Antigravity 逐波验收标准（每波写完交给我查）

- **Wave 1 验收**：重点查 `projectPublicCase` 是否 100% 剥离 `hiddenTruth` / `puzzle.solution`、`Continuity Guard` 是否能拦截伪造 ID 和重复矛盾、`Step 5 Client` 的 `strict: true` JSON Schema 与 1-shot 修复重试是否正确。
- **Wave 2 验收**：用 `ego-browser` 真机打开 `http://localhost:3000` 完整走通 Case 1 & Case 2（截图审查视觉是否达到评委惊艳级、去人机味、无排版溢出、矛盾闪光与拼图交互顺滑）。
- **Wave 3 验收**：实测填入真 `STEPFUN_API_KEY` 跑一轮 `pnpm bench:step5`（15 轮真机基准报告）+ 现场用一句话生成新剧集并游玩，然后一键部署到公网 URL！
