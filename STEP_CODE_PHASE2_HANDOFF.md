# Step Code Desktop Phase 2 冲冠打磨指令手册 (`STEP_CODE_PHASE2_HANDOFF.md`)

Phase 1（Tasks 1–8）已全部验收通过。Phase 2（Tasks 9–14）把 **Step Theater** 从「好用的 MVP」打磨成「评委玩 30 秒就想给第一名的艺术级交互推理剧场」，同样拆成 **3 个 Wave（Wave 4 / Wave 5 / Wave 6）** 交给 Step Code Desktop 慢慢磨，每波做完我来做代码审计 + Ego-lite 真机截图验货！

---

## Wave 4 Prompt（复制到 Step Code Desktop：视觉艺术升级 + 红线推理证据板）

> Read `docs/plans/2026-12-31-phase2-championship-plan.md`, `docs/DESIGN.md`, and `docs/SPEC.md`.
>
> Implement **Task 9 and Task 10** strictly following the plan and TDD workflow:
> - **Task 9**:
>   - Fix the 3 Wave-3 visual/logic micro-items (`VerdictPlaybill` balanced wide explanation + contradiction breakdown; `PlaybillPoster` `aspect-[16/10]` clean framing without clipping + `train_noir` variant; `validate-blueprint.ts` + `stepfun-prompts.ts` coercing forged `theme` cleanly to `"custom_noir"`).
>   - Build `src/components/SuspectPortrait.tsx` (bespoke mid-century woodcut/noir SVG portraits reactive to composure tiers) and wire clickable suspect cards in `StageViewport` / `StageShell` with public alibi peek and skippable dialogue cadence reveal.
>   - Build `src/components/PlayscriptHistoryDrawer.tsx` (printed theatrical playscript scrollback highlighting crimson contradiction beats).
> - **Task 10**:
>   - Build `src/components/DeductionBoard.tsx` — interactive Noir Red-String Evidence Pinboard connecting the 3 Suspect portraits (top) and unlocked ivory Clue Slips (bottom) with solid crimson braided strings for verified contradictions and toggleable amber dashed hypothesis strings, plus one-click **"Confront on stage"** that pre-loads suspect + clue on the action bar.
>   - Persist `hypothesisLinks` per session in `src/lib/storage.ts` (backward-compatible with existing sessions and cleanly reset on Replay).
>
> Stop after Task 10. Run `pnpm typecheck && pnpm test && pnpm build` and report exact commit hashes and test counts.

---

## Wave 5 Prompt（Wave 4 验收后复制到 Step Code Desktop：第 3 案东方雪夜列车 + UV 涂黑文件拼图 + 压缩加密分享链）

> Continue from `docs/plans/2026-12-31-phase2-championship-plan.md`.
>
> Implement **Task 11 and Task 12**:
> - **Task 11**:
>   - Add `"train_noir"` theme and `"redacted_doc"` puzzle kind to `src/lib/schema.ts`.
>   - Author 3rd flagship case `src/cases/midnight-sleeper.ts` (*Midnight on the Orient Sleeper*, 1968 snowbound Zurich train, 3 suspects, 6 clues, 2 contradictions, UV redacted manifest puzzle) and register in `src/cases/index.ts`.
>   - Implement tactile **UV Redacted Document Inspector** inside `InlinePuzzleCard.tsx` (solution remains server-only) and update `/` Theater Marquee to a balanced 3-playbill layout visible above the fold on 1440×900.
> - **Task 12**:
>   - Upgrade `src/lib/sealed-token.ts` with `TOKEN_VERSION = 2` (`zlib.deflateRawSync` + AES-256-GCM + 64 KB decompression bomb guard, keeping `v1` decode backward-compatible).
>   - Add `POST /api/cases/from-token` and `/play/shared` so forged custom episodes can be shared via a single playable link without exposing `hiddenTruth`.
>   - Add **"Copy Episode Link"** for custom cases and spoiler-free **"Copy Scorecard"** + **"Download Playbill (.svg)"** on `VerdictPlaybill.tsx`.
>
> Stop after Task 12. Run `pnpm typecheck && pnpm test && pnpm build` and report exact commit hashes and test counts.

---

## Wave 6 Prompt（Wave 5 验收后复制到 Step Code Desktop：Step 5 导演遥测面板 + 后台提示 + 快捷键 + 全案基准）

> Continue from `docs/plans/2026-12-31-phase2-championship-plan.md`.
>
> Implement **Task 13 and Task 14**:
> - **Task 13**:
>   - Return `usage` telemetry in `/api/director/turn` `meta` and build `src/components/DirectorInspectorDrawer.tsx` (collapsible `Inspector` button for judges showing Live Step 5 engine, model, latency, first-pass schema rate, Continuity Guard violations, sanitized `StageBeat` JSON, and post-verdict-only "Director's Cut" `hiddenTruth` reveal).
> - **Task 14**:
>   - Build `src/lib/stagehand-hint.ts` (spoiler-free deterministic noir nudge) + global keyboard shortcuts (`B` Board, `H` Script History, `I` Inspector, `M` SFX, `1/2/3` choices, `?` help popover) in `StageShell.tsx`.
>   - Extend `scripts/bench-step5.ts` with `--case <id|all>` and `--include-forge`, and update `README.md` with Phase 2 gallery & Vercel deploy guide.
>
> Stop after Task 14. Run `pnpm typecheck && pnpm test && pnpm build && pnpm tsx scripts/bench-step5.ts --mock --case all --include-forge` and report exact commit hashes and results.
