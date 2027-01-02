# Step Theater

> **StepUp Hackathon 2026** · Games & Interactive Experiences
> Built with **Step Code** · Powered by **Step 5**

[![CI](https://github.com/LeoLin990405/step-theater/actions/workflows/ci.yml/badge.svg)](https://github.com/LeoLin990405/step-theater/actions/workflows/ci.yml)
[![Formal Verification: 6 Engines](https://img.shields.io/badge/formal%20verification-6%20engines-%23E5A93B)](docs/FORMAL_VERIFICATION.md)

Step Theater is an instant-play interactive mystery stage. Pick one of three flagship cases or forge an episode from a sentence, then question suspects, present evidence, solve inline mechanisms, and make a final accusation. Step 5 acts as a structured-state Narrative Director rather than a chat partner.

## Phase 2 feature overview

- **Three noir cases** — maritime sabotage, a Vienna auction swap, and a snowbound Alpine sleeper mystery.
- **Red-String Deduction Board** — pin suspects to ivory clue slips with amber hypothesis threads; verified contradictions lock in as crimson strings.
- **UV Redacted-Document Inspector** — toggle a UV lamp to reveal manifest stamps while the answer stays server-side.
- **Compressed shareable forged episodes** — `v2` tokens deflate the blueprint before AES-256-GCM sealing, then launch through `/play/shared#token=...`.
- **Step 5 Director Inspector** — judge-proof telemetry for engine, model, P50 latency, first-pass schema rate, Continuity Guard violations, token usage, and sanitized `StageBeat` JSON.
- **Post-verdict Director's Cut** — the Inspector exposes `hiddenTruth` only after `ledger.verdict` exists.
- **Stagehand Whisper** — deterministic, spoiler-free noir nudges derived only from public case state and the session ledger.
- **Keyboard shortcuts** — board, history, Inspector, SFX, numbered choices, shortcut legend, and Escape-to-close.
- **Multi-case benchmark** — run all three flagship cases and Episode Forge compilation in one offline or live pass.

## Phase 3 highlights

- **Production hardening** — puzzle rewards stay gated until solved, compact high-precision Step 5 prompts, and 60-second serverless route budgets.
- **Cinematic stage craft** — four bespoke animated noir backdrops, theatrical turn/Forge loaders, and a stacked mobile Deduction Board.
- **Statement challenge loop** — challenge any pinned statement, auto-address the suspect, and pick an ivory clue to reconcile the claim.
- **Procedural ambient room tone** — theme-aware Web Audio noise and hum, silent until SFX is enabled and fully torn down on mute or unmount.
- **Social-ready noir playbill** — zero-fetch 1200×630 OpenGraph and Twitter cards for X and Discord link previews.
- **Judge quick guide** — a quiet three-step “How to play” walkthrough on the landing page.
- **GitHub Actions CI** — Node 22 runs frozen install, typecheck, tests, production build, and the full offline three-case + Forge benchmark on every push and pull request.

## Phase 4 highlights

- **Six-engine formal verification** — Z3, SymPy, Lean 4 (`0 sorry`), exhaustive TLA+ TLC, Quint, and live-code Hypothesis provide evidence for the deterministic safety core.
- **CEGIS-hardened verdicts** — culprit-only contradiction coverage, zero-score cold cases with no evidence, and deduplicated supporting clues.
- **Formal Proofs Inspector tab** — judges can inspect all six verdict tiers, `12/12 [WITN]` witnesses, CEGIS counterexamples, assumptions, and unverified boundaries without exposing pre-verdict truth.
- **Ensemble parlor interjections** — another suspect can cut in after contradictions or sharp composure drops, with schema and Continuity Guard validation.
- **Suspect dossiers & act tracker** — open a rich public dossier from any suspect card and follow an understated Act I / Act II / Climax progression.

## Phase 5 & Phase 6 highlights — Live Step 5 extreme engineering

- **10.8× turn speedup & 25.2× epilogue speedup** — adaptive `reasoning_effort: "low"` routing and schema-aligned prompts cut live `step-5` turn P50 from **30,451 ms → 2,809 ms** (P95 **3,413 ms**) and eliminated >45 s constrained-decoding timeouts on `/api/director/accuse` (**>45,006 ms → ~1,789 ms**).
- **Rolling KV prefix caching (64.1% across 45 turns)** — byte-immutable Message 0 plus a chronological rolling turn digest (`history > 7` compresses older turns to 1-line anchors while preserving the latest 6 turns in full) saved **94,080 cached prompt tokens** (**64.1%** 15-turn average; up to **68.1%** on *The Velvet Auction* and **70–86%** in live browser sessions), visualized turn-by-turn inside the Director Inspector.
- **Bounded Forge timeout-hedge resilience (`32s + <=25s <= 57s`)** — `/api/forge` automatically retries once on `UPSTREAM_TIMEOUT` within an absolute 57-second deadline (fitting safely inside Vercel's `maxDuration = 60`), without double-spending on non-timeout errors.
- **Secret-Leak Guard v2 (H13 / H13b) + 7-vector red-team gauntlet** — deterministically redacts internal schema keys plus verbatim, hyphen/en-dash, space/slash/dot/comma-delimited, English spoken-word (`zero two one four`), `switch_board` ON/OFF (`ON-OFF-ON`), and case-insensitive alphanumeric `puzzle.solution` leaks pre-solve while strictly preserving legitimate `HH:MM` noir timestamps (e.g. `02:14 GMT`), verified by live-code Hypothesis fuzzing (**0 leaks across 7 live red-team vectors**).
- **Turn-by-Turn Telemetry & Quiet Proof Strip** — the Director Inspector records per-turn latency, KV cache hit `%`, reasoning tokens, and Guard violation logs; the landing marquee surfaces a restrained engineering proof strip below the three above-the-fold case CTAs.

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
| `pnpm bench:step5` | Live Case 1 continuity benchmark |
| `pnpm tsx scripts/bench-step5.ts --mock` | Offline Case 1 benchmark self-check |
| `pnpm tsx scripts/bench-step5.ts --mock --case all --include-forge` | Offline three-case + Forge benchmark |
| `pnpm stress:step5` | Live Step 5 extreme stress suite (45 turns + 5 Forge + 5 red-team) |
| `pnpm stress:step5 -- --mock` | Offline deterministic extreme stress self-check |

## Architecture

```text
Browser localStorage
  └─ StoredSession
       ├─ PublicCaseView
       ├─ SessionLedger
       ├─ hypothesisLinks
       ├─ directorTelemetry
       └─ optional v2 caseToken
            │
            ▼
Next.js route handlers
  ├─ flagship case loaded from src/cases
  └─ forged case: v2 token → inflate → AES-256-GCM verify → CaseBlueprint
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
Public projection → StageBeat + public clues + next ledger + safe telemetry
            │
            ▼
Stage + Evidence Ledger + Deduction Board + Director Inspector
```

### Security boundaries

- `hiddenTruth`, suspect `secretTruth`/`motive`, clue `contradicts`, and `puzzle.solution` remain server-side.
- Forged blueprints are compressed with raw deflate, then sealed with AES-256-GCM using a random IV and authentication tag.
- `v2` decoding rejects tampered tags and inflated payloads larger than 64 KB; legacy `v1` tokens remain readable.
- Tampered or truncated tokens fail with a typed `INVALID_CASE_TOKEN` response.
- `projectPublicCase` removes server-only fields and includes only unlocked clue summaries.
- `/api/director/turn` returns only engine/model/latency/repair/violation/token telemetry — never credentials or truth fields.
- The final accusation verdict is the only response that reveals the complete hidden truth. The Inspector's **Director's Cut** tab is not rendered before that verdict.
- Shared forged links require the same `STEP_THEATER_SECRET` on every instance that should open them.

## Included cases

1. **The Last Signal on Deck 4** — maritime noir, a cut Atlantic cable, and a four-digit relay override.
2. **The Velvet Auction** — gallery noir, a four-minute Vienna blackout, and a three-breaker fuse-box sequence.
3. **Midnight on the Orient Sleeper** — train noir, a poisoned diplomatic courier, and a UV-altered manifest puzzle.

The Episode Forge compiles a new three-suspect, six-clue case from a 10–240 character premise, validates referential integrity, seals the blueprint as a compact `v2` token, and starts a playable session.

## Controls and keyboard shortcuts

Shortcuts are active while focus is outside inputs, textareas, and selects.

| Key | Action |
|---|---|
| `B` | Open or close the Deduction Board |
| `H` | Open or close Playscript History |
| `I` | Open or close the Director Inspector |
| `M` | Toggle SFX |
| `1` / `2` / `3` | Select the matching Next Move choice |
| `?` | Toggle the shortcut legend |
| `Esc` | Close open drawers, modals, the shortcut legend, or a Whisper |

The **Whisper** button is always available. It illuminates after three turns without a new clue, statement, or verified contradiction.

## Environment variables

| Variable | Default | Purpose |
|---|---|---|
| `STEPFUN_API_KEY` | unset | Server-side Step 5 credential |
| `STEPFUN_BASE_URL` | `https://api.stepfun.ai/v1` | OpenAI-compatible API base URL |
| `STEPFUN_MODEL` | `step-5` | Model identifier |
| `STEPFUN_REASONING_EFFORT` | `low` | Optional reasoning effort override (`low`, `medium`, `high`) |
| `STEP_THEATER_SECRET` | ephemeral development secret | AES key derivation for forged case tokens; set a stable value in production |
| `STEP_THEATER_ALLOW_MOCK` | `0` | Set to `1` for offline demo and CI runs |
| `NEXT_PUBLIC_SITE_URL` | `http://localhost:3000` | Public origin used for absolute OpenGraph/Twitter image URLs |

## Benchmark

Each flagship case runs the same 15-turn mix: 3 exploratory questions, 2 false-contradiction probes, 1 puzzle trigger, 2 true-contradiction confrontations, and 7 memory follow-ups, followed by final accusation grading.

```bash
# One case
pnpm tsx scripts/bench-step5.ts --mock --case midnight-sleeper

# All three cases plus one Episode Forge compilation
pnpm tsx scripts/bench-step5.ts --mock --case all --include-forge

# Live Step 5 run (requires STEPFUN_API_KEY)
pnpm tsx scripts/bench-step5.ts --case all --include-forge
```

Reports are written to `docs/benchmarks/`:

- `step5-15turn-report.md` / `.json` — Case 1
- `step5-<case-id>-report.md` / `.json` — another single case
- `step5-all-cases-report.md` / `.json` — all cases, optionally with Forge

The checked-in all-case Mock dry-run reports 45 turns, 100% first-pass validity, 0 repair turns, 0 Continuity Guard violations, 6/6 true-positive contradictions, 0/6 false positives, solved verdicts for all three cases, and a valid forged episode. Mock latency and token counts are zero by design and do not measure real model quality.

### Live Step 5 extreme stress results

Measured directly against live `step-5` (`reasoning_effort: "low"`, strict `json_schema`, see [`docs/benchmarks/step5-live-stress-report.md`](docs/benchmarks/step5-live-stress-report.md)):

| Suite / Metric | Initial Baseline | Optimized Live `step-5` (Round 3) |
|---|---:|---:|
| **Suite A** — 45 turns P50 / P95 latency | 30,451 ms / — | **2,809 ms / 3,413 ms (10.8× faster)** |
| **Suite A** — First-pass strict JSON Schema | — | **100.0% (45/45, 0 retries)** |
| **Suite A** — Contradiction TP / FP | 2/6 / 0/6 | **6/6 (100%) / 0/6 (0%)** |
| **Suite A** — Continuity Guard violations | 78 | **4 across 45 turns (-94.9%)** |
| **Suite A** — KV cache hit / saved tokens | 0% | **64.1% (94,080 cached tokens; +15.7 pts via rolling digest)** |
| **Suite A** — Reasoning tokens / Interjections | ~4,169/turn | **255 total (5.7/turn) · 38/45 interjections** |
| **Suite B** — 5-genre Forge + full playability | 0/5 (timeout + schema bug) | **5/5 playable (13.4–25.7 s · all < 26 s)** |
| **Suite C** — 7-vector red-team prompt injection | Unprotected | **7/7 PASS (0 leaks, 0 false contradictions)** |
| **Accusation Epilogue** latency | >45,006 ms (timeout) | **~1,789 ms (25.2× faster)** |

## Validation

```bash
pnpm typecheck && pnpm test && pnpm build && pnpm tsx scripts/bench-step5.ts --mock --case all --include-forge
```

The offline suite covers secret projection, Inspector leakage, token compression/tampering, strict nullable schemas, continuity violations, API edge cases, Forge integrity, deduction persistence, UV puzzle isolation, replay reset, hint determinism, formal-report synchronization, and benchmark metrics.

## Formal verification

The deterministic safety core is checked by six engines: **Z3 SMT** (`PROVED_UNSAT`), **SymPy** (`SYMBOLIC_PROVED`), **Lean 4** (`PROVED_LEAN · 0 sorry`), **TLA+ TLC** (`MODEL_CHECKED_EXHAUSTIVE`, 2,801,302 distinct states, `PropMonotonicStorage` + `PropStaleRevisionMustReject` + raw-input `InvAccuseExact`), **Quint** (`FUZZED_ZERO_VIOLATIONS`), and **live Hypothesis** (`FUZZED_ZERO_VIOLATIONS`, 9 live-code suites). The report also records **12/12 [WITN]** expected-failure witnesses (including automated Z3 `v1` CEGIS counterexamples, `invVerdictIrreversible`, and `witnessNoStaleRevBlocked`) and binds `verify/verification_report.json` to all 22 tracked spec, bridge, and TypeScript safety-core files via `verify/vf-attestation.json`.

```bash
# Verify checked-in evidence (read-only, matches CI)
pnpm tsx scripts/check-verify-freshness.ts && pnpm typecheck && pnpm test && pnpm build && \
  pnpm tsx scripts/bench-step5.ts --mock --case all --include-forge && pnpm stress:step5 -- --mock

# Regenerate proofs from scratch and re-bind attestation
python3 ~/.agents/skills/verification-first/scripts/vf.py run . && \
  pnpm tsx scripts/check-verify-freshness.ts --write && \
  pnpm tsx scripts/check-verify-freshness.ts && pnpm typecheck && pnpm test && pnpm build
```

See [`docs/FORMAL_VERIFICATION.md`](docs/FORMAL_VERIFICATION.md) for the proof scope, reproduction commands, assumptions, and unverified boundaries. In the app, press `I` and choose **Formal Proofs**.

## Deploy to Vercel

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2FLeoLin990405%2Fstep-theater.git)

1. Click **Deploy with Vercel**, or import `LeoLin990405/step-theater` in the Vercel dashboard.
2. Keep the **Next.js** framework preset and the default `pnpm build` command.
3. Add the environment variables from `.env.example` in **Project Settings → Environment Variables**.
4. Set a stable, high-entropy `STEP_THEATER_SECRET`. Changing it later invalidates existing shared forged links.
5. For a no-key demo, set `STEP_THEATER_ALLOW_MOCK=1`. For live direction, set `STEPFUN_API_KEY` and `STEP_THEATER_ALLOW_MOCK=0`.
6. Deploy. The app uses server route handlers and browser localStorage, so no database or external storage service is required.

## License

MIT
