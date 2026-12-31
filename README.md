# Step Theater

> **StepUp Hackathon 2026** · Games & Interactive Experiences
> Built with **Step Code** · Powered by **Step 5**

Step Theater is an instant-play interactive mystery stage. Pick a flagship case or forge one from a sentence, then question suspects, present evidence, solve inline mechanisms, and make a final accusation. Step 5 acts as a structured-state Narrative Director rather than a chat partner.

## Quickstart

Requirements: Node.js 22+ and pnpm.

```bash
pnpm install
cp .env.example .env.local
```

Run the deterministic offline demo without an API key:

```bash
STEP_THEATER_ALLOW_MOCK=1 pnpm dev
```

Open <http://localhost:3000>. The header shows **Offline Demo** when mock mode is active.

For live Step 5 direction, fill `.env.local`:

```dotenv
STEPFUN_API_KEY=your-server-side-key
STEPFUN_BASE_URL=https://api.stepfun.ai/v1
STEPFUN_MODEL=step-5
STEP_THEATER_SECRET=use-a-long-random-passphrase-or-32-byte-hex
STEP_THEATER_ALLOW_MOCK=0
```

Then run `pnpm dev`. Never prefix `STEPFUN_API_KEY` with `NEXT_PUBLIC_` and never commit `.env.local`.

## Scripts

| Command | Purpose |
|---|---|
| `pnpm dev` | Next.js development server |
| `pnpm build` | Production build |
| `pnpm start` | Serve the production build |
| `pnpm typecheck` | Strict TypeScript check |
| `pnpm test` | Offline deterministic Vitest suite |
| `pnpm bench:step5` | Live 15-turn Step 5 continuity benchmark |
| `pnpm tsx scripts/bench-step5.ts --mock` | Offline benchmark self-check |

## Architecture

```text
Browser localStorage
  └─ StoredSession { public case view, ledger, optional caseToken }
       │
       ▼
Next.js route handlers
  ├─ flagship case loaded from src/cases
  └─ forged case unsealed from AES-256-GCM caseToken
       │
       ▼
Step 5 client (native fetch, strict json_schema, one-shot repair)
  or deterministic Mock Director
       │
       ▼
Continuity Guard
  ├─ valid IDs only
  ├─ no duplicate contradictions
  ├─ composure bounds
  └─ guaranteed choices
       │
       ▼
Public projection → StageBeat + public clues + next ledger
```

### Security boundaries

- `hiddenTruth`, suspect `secretTruth`/`motive`, clue `contradicts`, and `puzzle.solution` remain server-side.
- Forged blueprints are sealed with AES-256-GCM using a random IV and authentication tag.
- Tampered or truncated tokens fail with a typed `INVALID_CASE_TOKEN` response.
- `projectPublicCase` removes server-only fields and includes only unlocked clue summaries.
- The final accusation verdict is the only response that reveals the complete hidden truth.

## Included cases

1. **The Last Signal on Deck 4** — maritime noir, a cut Atlantic cable, and a 4-digit relay override.
2. **The Velvet Auction** — gallery noir, a four-minute Vienna blackout, and a three-breaker fuse-box sequence.

The Episode Forge compiles a new three-suspect, six-clue case from a 10–240 character premise, validates referential integrity, seals the blueprint, and starts a playable session.

## Environment variables

| Variable | Default | Purpose |
|---|---|---|
| `STEPFUN_API_KEY` | unset | Server-side Step 5 credential |
| `STEPFUN_BASE_URL` | `https://api.stepfun.ai/v1` | OpenAI-compatible API base URL |
| `STEPFUN_MODEL` | `step-5` | Model identifier |
| `STEP_THEATER_SECRET` | ephemeral development secret | AES key derivation for forged case tokens; set a stable value in production |
| `STEP_THEATER_ALLOW_MOCK` | `0` | Set to `1` for offline demo and CI runs |

## Benchmark

The benchmark runs the specified 15-turn mix on Case 1: 3 exploratory questions, 2 false-contradiction probes, 1 puzzle trigger, 2 true-contradiction confrontations, and 7 memory follow-ups, followed by final accusation grading.

```bash
pnpm tsx scripts/bench-step5.ts --mock
pnpm bench:step5
```

Reports are written to:

- `docs/benchmarks/step5-15turn-report.md`
- `docs/benchmarks/step5-15turn-report.json`

The checked-in Mock dry-run currently reports 100% first-pass validity, 0 repair turns, 0 Continuity Guard violations, 2/2 true-positive contradictions, 0/2 false positives, and a solved verdict. Mock latency and token counts are zero by design and do not measure real model quality.

## Validation

```bash
pnpm typecheck && pnpm test && pnpm build && pnpm tsx scripts/bench-step5.ts --mock
```

The test suite covers secret projection, token tampering, strict nullable schemas, continuity violations, API edge cases, Forge integrity, component rendering, replay reset, and benchmark metrics.

## License

MIT
*** End Patch
