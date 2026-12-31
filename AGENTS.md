# AGENTS.md — Step Theater Development Rules

This repository is built for **StepUp Hackathon 2026 (Games & Interactive Experiences)** using **Step Code Desktop / CLI**, powered by **Step 5**.

## Authoritative Documents (Read Before Coding)

1. `docs/SPEC.md` — Technical architecture, Typed State Schema, Step 5 Director contract, Continuity Guard invariants, and API endpoints.
2. `docs/DESIGN.md` — Visual identity, color tokens, typography, stage layout, interaction choreography, and the 2 flagship cases.
3. `docs/plans/2026-12-31-step-theater-plan.md` — Task-by-task implementation plan with exact file paths, interfaces, tests, and verification commands.

## Non-Negotiable Constraints

- **Step 5 is the core AI engine**: Every live narrative turn (`/api/director/turn`) and custom episode compilation (`/api/forge`) MUST call Step 5 via OpenAI-compatible Chat Completions (`STEPFUN_BASE_URL`, default `https://api.stepfun.ai/v1`, model `STEPFUN_MODEL`, default `step-5`) with `response_format: { type: "json_schema", ... }` and a 1-shot repair fallback.
- **No leaked secrets or private truth**:
  - NEVER commit `.env`, API keys, UIDs, or credentials.
  - NEVER send `CaseBlueprint.hiddenTruth` to the browser client. Only expose public case data + unlocked clues + statements; seal custom forged blueprints with server-side HMAC/AES token.
- **No generic AI dark-mode chat UI**: Follow `docs/DESIGN.md` strictly (Mid-Century Cinema Dossier palette, Fraunces + IBM Plex typography, split Stage + Evidence Ledger layout, tactile ivory clue cards, single orchestrated Contradiction Flash).
- **Offline tests must stay free & deterministic**: `pnpm test` and `pnpm build` MUST pass with zero network calls and zero API spend (using the deterministic Mock Director). Live Step 5 calls happen only when `STEPFUN_API_KEY` is set or during `pnpm bench:step5`.
- **TDD & Small Commits**: Implement one Task at a time from `docs/plans/2026-12-31-step-theater-plan.md`. Run `pnpm typecheck && pnpm test && pnpm build` before marking a wave complete.

## Standard Commands

```bash
pnpm install
pnpm typecheck     # tsc --noEmit
pnpm test          # vitest run (offline deterministic suite)
pnpm build         # next build
pnpm dev           # http://localhost:3000
pnpm bench:step5   # live 15-turn Step 5 continuity benchmark (requires STEPFUN_API_KEY)
```
