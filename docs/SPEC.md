# Step Theater — Technical Specification (`SPEC.md`)

## 1. Product Goal & Scope

Build **Step Theater**, an instant-play interactive mystery web theater powered by **Step 5** (`step-5`) and built with **Step Code Desktop / CLI** for **StepUp Hackathon 2026 (Games & Interactive Experiences)**.

### Core Promise (from Hackathon Registration)
- **Target audience**: Interactive fiction & mystery game players (and hackathon judges testing within 3 minutes).
- **Input**: Pick one of 3 flagship cases (zero login, instant play) OR enter a 1-sentence premise to forge a custom episode; then question suspects, present evidence cards, solve inline puzzles, and make a final accusation.
- **Step 5 core AI role**: Acts as a **Structured-State Narrative Director** via OpenAI-compatible Chat Completions (`response_format: json_schema`), maintaining multi-turn continuity across clues, suspect motives, composure, and contradictions—and compiling 1-sentence premises into valid playable `CaseBlueprint`s.
- **Visible milestone by Jan 6**: Live deployed web theater with 3 polished playable cases + 1-click custom episode generator + real Step 5 stress & 6-engine formal verification reports.

---

## 2. Tech Stack & Project-Wide Constraints

- **Runtime**: Node.js `>= 22` (tested locally on Node 26 + pnpm 12).
- **Framework**: Next.js 16 (App Router) + React 19 + TypeScript (strict mode) + Tailwind CSS v4.
- **Validation**: `zod` v4 (`zod/v4` or `zod` v4 API) for all runtime schemas (`CaseBlueprint`, `SessionLedger`, `DirectorTurnOutput`, API request/response payloads).
- **Testing**: `vitest` (`pnpm test`) — MUST run 100% offline with zero external API calls.
- **Zero External Database**:
  - Flagship cases live as typed modules under `src/cases/`.
  - Active play state persists in browser `localStorage` keyed by `sessionId`.
  - **Secret Integrity**: `hiddenTruth` NEVER reaches the browser in plaintext.
    - Flagship cases: server loads `hiddenTruth` from `src/cases/` by `caseId`.
    - Forged custom cases: server seals the full `CaseBlueprint` (including `hiddenTruth`) into an authenticated **AES-256-GCM opaque `caseToken`** (`src/lib/sealed-token.ts`) returned to the client. Client sends `caseToken` back on `/api/director/turn` and `/api/director/accuse` so serverless cold starts remain 100% stateless AND players cannot inspect the culprit in DevTools.
- **Zero Heavy LLM SDKs**: Use native Node `fetch` against `${STEPFUN_BASE_URL}/chat/completions` so request headers, `response_format`, timeouts, and repair retries are fully observable and testable.

### Environment Variables (`.env.example`)
| Variable | Default | Purpose |
|---|---|---|
| `STEPFUN_API_KEY` | unset | StepFun API key (server-side only, never prefixed `NEXT_PUBLIC_`). When unset, live API returns `503` unless `STEP_THEATER_ALLOW_MOCK=1`. |
| `STEPFUN_BASE_URL` | `https://api.stepfun.ai/v1` | OpenAI-compatible base URL (can switch to `https://api.stepfun.com/v1` during dev with domestic Step Plan). |
| `STEPFUN_MODEL` | `step-5` | Model ID sent in chat completions. |
| `STEP_THEATER_SECRET` | ephemeral dev secret | 32-byte hex or passphrase used to derive AES-256-GCM key for sealed custom `caseToken`s. |
| `STEP_THEATER_ALLOW_MOCK` | `0` | Set `1` for offline demo/CI runs using the deterministic Mock Director; UI displays `Offline Demo` badge when mock answers a turn. |

---

## 3. Typed State Schema (`src/lib/schema.ts`)

### 3.1 `CaseBlueprint` (Server-Authoritative)
```ts
type Mood = "storm" | "velvet" | "tension" | "revelation" | "verdict";

interface Clue {
  id: string;              // e.g. "clue_burnt_relay"
  title: string;           // <= 48 chars
  summary: string;         // <= 220 chars, printed on ivory card
  location: string;        // e.g. "Deck 4 Service Lift"
  startsUnlocked: boolean; // initial clues shown on Turn 0
  contradicts?: {
    suspectId: string;
    claimKeyword: string;  // short canonical description of the lie it exposes
  };
}

interface Suspect {
  id: string;              // e.g. "suspect_voss"
  name: string;
  role: string;
  portraitSeed: string;    // deterministic SVG silhouette/motif seed
  initialComposure: number;// 0..100 (default 80)
  publicAlibi: string;
  secretTruth: string;     // SERVER ONLY — stripped before client projection
  motive: string;          // SERVER ONLY
}

interface InlinePuzzle {
  id: string;
  title: string;
  prompt: string;
  kind: "code_lock" | "switch_board" | "redacted_doc";
  solution: string;        // SERVER ONLY (4 digits, 3 binary bits, or 4 uppercase alphanumeric chars)
  hintClueId: string;      // clue ID that helps solve it (startsUnlocked for forged cases)
  unlocksClueId: string;   // clue ID unlocked upon solving
}

interface HiddenTruth {
  culpritId: string;
  realMotive: string;
  methodSummary: string;
  keyContradictions: Array<{
    id: string;
    suspectId: string;
    clueId: string;
    summary: string;
  }>;
}

interface CaseBlueprint {
  id: string;
  title: string;
  subtitle: string;
  setting: string;
  premise: string;
  theme: "maritime_noir" | "gallery_noir" | "train_noir" | "custom_noir";
  maxTurns: number;        // default 15
  openingScene: StageBeat;
  suspects: Suspect[];     // exactly 3
  clues: Clue[];           // 5..7
  puzzle: InlinePuzzle;
  hiddenTruth: HiddenTruth;// SERVER ONLY
}
```

### 3.2 `PublicCaseView` (Client-Safe Projection)
`projectPublicCase(blueprint)` MUST strip:
- `blueprint.hiddenTruth`
- every `suspect.secretTruth` and `suspect.motive`
- every `clue.contradicts`
- `blueprint.puzzle.solution`
- locked clues' full `summary` (only unlocked clues are shown in the client ledger)

### 3.3 `StageBeat` & `DirectorTurnOutput` (Typed State emitted per turn)
```ts
interface StageBeat {
  mood: Mood;
  locationLabel: string;
  stageDirection: string;        // 1-2 sentences, italic atmospheric cue
  speakerId: string | "narrator";// valid suspectId or "narrator"
  speakerName: string;
  dialogue: string;              // playscript line (<= 480 chars)
  recordedStatement?: {          // optional pinned suspect claim added to ledger
    suspectId: string;
    quote: string;
  };
  unlockedClueIds: string[];     // newly unlocked clue IDs (validated against blueprint)
  puzzleTriggered: boolean;      // true if inline puzzle should appear now
  contradictionVerified?: {      // fires the signature Crimson Wax-Seal Flash!
    contradictionId: string;
    suspectId: string;
    clueId: string;
    explanation: string;
  };
  composureDeltas: Array<{       // clamped to [-35, +15], final composure clamped 0..100
    suspectId: string;
    delta: number;
  }>;
  choices: Array<{               // 2..3 structured next actions
    id: string;
    label: string;
    targetSuspectId?: string;
    suggestedClueId?: string;
  }>;
}
```

### 3.4 `SessionLedger` (Deterministic Continuity State)
```ts
interface SessionLedger {
  sessionId: string;
  caseId: string;
  caseToken?: string;            // present only for forged custom cases
  turn: number;                  // 0..maxTurns
  unlockedClueIds: string[];
  puzzleSolved: boolean;
  verifiedContradictionIds: string[];
  suspectComposure: Record<string, number>;
  statements: Array<{ turn: number; suspectId: string; speakerName: string; quote: string }>;
  history: Array<{
    turn: number;
    playerAction: string;
    presentedClueId?: string;
    beat: StageBeat;
  }>;
  verdict?: AccusationResult;
}
```

---

## 4. Continuity Guard (`src/lib/continuity-guard.ts`)

LLM outputs are **never trusted raw**. Every `DirectorTurnOutput` from Step 5 passes through `applyContinuityGuard(blueprint, ledger, rawBeat)`:
1. **Valid ID filtering**: Drop any `unlockedClueIds` not present in `blueprint.clues` or already in `ledger.unlockedClueIds`.
2. **Speaker validation**: If `speakerId !== "narrator"` and not in `blueprint.suspects`, coerce to `"narrator"`.
3. **Contradiction verification**: Accept `contradictionVerified` ONLY if:
   - `contradictionId` exists in `blueprint.hiddenTruth.keyContradictions` (or matches a suspect + unlocked clue pair in `keyContradictions`),
   - the `clueId` is currently unlocked in `ledger` (or was just presented), AND
   - it has not already been recorded in `ledger.verifiedContradictionIds`.
4. **Composure bounds**: Clamp each delta to `[-35, +15]` and each suspect's resulting composure to `[0, 100]`.
5. **Choice guarantee**: Ensure at least 2 valid choices (if empty after filtering, synthesize deterministic fallback choices referencing active suspects).
6. **Violation telemetry**: Return `{ sanitizedBeat, nextLedger, violations: string[] }` so tests and the 15-turn benchmark can measure exact model adherence!

---

## 5. Step 5 Client & 3-Layer Structured Output Guard (`src/lib/stepfun-client.ts`)

Request path for every AI call:
1. Build system prompt (full `CaseBlueprint` including `hiddenTruth` + current `SessionLedger` summary) + user turn payload (`playerAction`, optional `presentedClueId`, optional `targetSuspectId`).
2. Call `POST ${STEPFUN_BASE_URL}/chat/completions` with:
   - `model: STEPFUN_MODEL` (`step-5`)
   - `response_format: { type: "json_schema", json_schema: { name, strict: true, schema } }`
   - `temperature: 0.4` (for turn direction) / `0.7` (for Episode Forge)
   - `AbortSignal.timeout(35_000)`
3. Parse JSON + validate with Zod.
4. **Automatic 1-shot Repair Retry**:
   - If the API rejects `json_schema` (HTTP 400 with unsupported format error), retry once with `response_format: { type: "json_object" }` + explicit schema reminder.
   - If JSON parse or Zod validation fails, retry once appending the exact Zod error path & message to the messages array.
5. If retry still fails or upstream times out/429s, return typed error `{ ok: false, code: "UPSTREAM_UNAVAILABLE" | "SCHEMA_FAILURE", retryable: true }` — NEVER corrupt client `SessionLedger`!

---

## 6. API Routes (`src/app/api/`)

| Method & Path | Input | Output | Notes |
|---|---|---|---|
| `GET /api/health` | — | `{ ok: true, mode: "live" \| "mock", model, baseUrlHost }` | Never leaks API key. |
| `GET /api/cases` | — | `{ cases: PublicCaseSummary[] }` | Lists the 3 flagship cases (no hidden truth). |
| `GET /api/cases/[id]` | — | `{ caseView: PublicCaseView }` | Returns client-safe blueprint for a flagship case. |
| `POST /api/director/turn` | `{ caseId, caseToken?, ledger, action, targetSuspectId?, presentedClueId? }` | `{ ok: true, beat, nextLedger, meta: { engine, repaired, latencyMs, violations } }` | Runs Step 5 + Continuity Guard. |
| `POST /api/puzzle/solve` | `{ caseId, caseToken?, ledger, attempt }` | `{ ok: true, solved: boolean, unlockedClue?, message }` | Deterministic server-side puzzle verification (solution never sent to client). |
| `POST /api/director/accuse` | `{ caseId, caseToken?, ledger, suspectId, clueIds, motive }` | `{ ok: true, verdict: AccusationResult }` | Grades culprit + clue coverage + Step 5 narrative epilogue, reveals full `hiddenTruth` post-verdict. |
| `POST /api/forge` | `{ premise: string }` (10..240 chars) | `{ ok: true, caseView: PublicCaseView, caseToken: string }` | Step 5 compiles a full `CaseBlueprint` (validated by Zod + structural invariants), seals `caseToken`, returns playable public view. |

---

## 7. Web Audio Stage Synthesizer (`src/lib/stage-audio.ts`)

Zero external audio files (eliminating broken assets and CDN latency). Pure browser `AudioContext` synthesis (muted until user interaction, togglable via header `SFX` button, silenced when `prefers-reduced-motion` or muted):
- `playClueSlip()`: subtle filtered white-noise paper rustle (`90ms`).
- `playContradictionStinger()`: dramatic low minor-ninth brass/triangle chord swell (`420ms`).
- `playPuzzleUnlock()`: crisp mechanical relay double-click + warm bell chime (`240ms`).
- `playVerdictCurtain(solved)`: warm resolved major chord (solved) or somber minor cadence (cold case).

---

## 8. 48-Hour Benchmark Harness (`scripts/bench-step5.ts`)

Command: `pnpm bench:step5` (requires `STEPFUN_API_KEY`).
Runs a scripted **15-turn playtest** on Case 1 (`last-signal-deck-4`), including:
- 3 exploratory questions,
- 2 false-contradiction probes (presenting an irrelevant clue — model MUST NOT fire `contradictionVerified`),
- 1 puzzle solve trigger,
- 2 true-contradiction confrontations (presenting `clue_burnt_relay` to Voss, then `clue_micro_shear` to Voss — model MUST fire `contradictionVerified`),
- 7 follow-up cross-examinations testing memory of Turn 1–5 statements,
- Final accusation grading.

Outputs JSON + Markdown report to `docs/benchmarks/step5-15turn-report.md` recording:
- First-pass JSON/Zod valid rate (`%`)
- Repair-retry count
- Continuity Guard violation count
- False-positive & true-positive contradiction accuracy
- P50 / P95 latency (ms) and total prompt/completion tokens
