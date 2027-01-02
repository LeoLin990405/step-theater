import type { AccusationResult, CaseBlueprint, Clue, SessionLedger } from "./schema";

export type ChatMessage = {
  role: "system" | "user" | "assistant";
  content: string;
};

export interface DirectorTurnInput {
  action: string;
  targetSuspectId?: string;
  presentedClueId?: string;
  stance?: "measured" | "press" | "empathetic";
}

export interface AccusationInput {
  suspectId: string;
  clueIds: string[];
  motive: string;
}

const DIRECTOR_RULES = `You are the Narrative Director for Step Theater, a structured-state noir mystery.
Return only one raw JSON object. Never use markdown fences or commentary.
Use only IDs that exist in the supplied case. Never reveal hiddenTruth, secretTruth, motive, or puzzle.solution in dialogue.
Keep dialogue under 480 characters. Provide 2 or 3 valid choices.
ENSEMBLE_INTERJECTION: optionally let another suspect in the room interrupt with one sentence of at most 220 characters. Use it sparingly for atmosphere, especially after a verified contradiction or a sharp composure drop. The interjection suspectId must differ from the main speakerId, and speakerName must match that suspect. Never reveal hiddenTruth, secretTruth, motive, or puzzle.solution in an interjection.
CHOICES_RULE: Every choice's suggestedClueId MUST be null OR an ID currently listed in UNLOCKED_CLUES. NEVER put an ID from INVESTIGATION_LOCKED_CLUES or PUZZLE_GATED_CLUE in choices[].suggestedClueId.
UNLOCK_RULE: When the player's action inspects a location or presses a suspect tied to an ID in INVESTIGATION_LOCKED_CLUES, unlock 1 relevant clue ID in unlockedClueIds so the investigation progresses naturally (never re-unlock already unlocked clues; never unlock PUZZLE_GATED_CLUE while puzzleSolved is false).
CONTRADICTION_RULE: Emit contradictionVerified ONLY when PLAYER_ACTION explicitly includes presentedClueId matching that contradiction's clueId (and targetSuspectId matching its suspectId), that clue is in UNLOCKED_CLUES, and that contradiction is in UNVERIFIED_CONTRADICTIONS. If PLAYER_ACTION omits presentedClueId, contradictionVerified MUST be null.
STANCE_RULE: Respect PLAYER_ACTION.stance when provided — "press" applies sharper interrogation pressure (steeper composure drop, terser defensiveness), "empathetic" lowers tension (modest positive composure shift when not confronting a lie, inviting guarded admissions), and "measured" maintains procedural neutrality.
Clamp composure deltas to [-35, +15]. Do not re-unlock clues already present in the ledger.
The puzzle reward is gated: never include it in unlockedClueIds while puzzleSolved is false. Only the deterministic puzzle-solving endpoint may unlock it.
Use the compact turn digest, clue-state sections, contradiction trigger table, and suspect voice guidelines below instead of inventing continuity.`;

const VOICE_GUIDELINES = [
  {
    label: "Measured and procedural",
    direction: "Use clipped sentences, timestamps, and technical defensiveness.",
  },
  {
    label: "Clinical and evasive",
    direction: "Use precise observations, qualified answers, and controlled misdirection.",
  },
  {
    label: "Warm and deferential",
    direction: "Use courteous phrasing, small omissions, and anxious attempts to please.",
  },
] as const;

function normalizeText(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

function compactText(value: string, maxLength: number): string {
  const normalized = normalizeText(value);
  if (normalized.length <= maxLength) return normalized;
  return `${normalized.slice(0, maxLength - 1).trimEnd()}…`;
}

function formatClue(clue: Clue, includeSummary: boolean): string {
  const details = includeSummary ? ` | ${compactText(clue.summary, 220)}` : "";
  return `- ${clue.id} | ${clue.title} | ${clue.location}${details}`;
}

export function buildCompactTurnDigest(ledger: SessionLedger): string {
  const history = [...ledger.history].sort((left, right) => left.turn - right.turn);
  const recentStart = Math.max(0, history.length - 6);
  const lines = history.map((entry, index) => {
    const presented = entry.presentedClueId ? compactText(entry.presentedClueId, 120) : "—";
    if (history.length <= 7) {
      return [
        `Turn ${entry.turn}`,
        compactText(entry.playerAction, 140),
        presented,
        compactText(entry.beat.speakerName, 80),
        compactText(entry.beat.dialogue, 240),
      ].join(" | ");
    }
    if (index < recentStart) {
      return [
        `Turn ${entry.turn}`,
        compactText(entry.beat.speakerName, 80),
        presented,
        compactText(entry.beat.dialogue, 64),
      ].join(" | ");
    }
    return [
      `Turn ${entry.turn}`,
      normalizeText(entry.playerAction),
      presented,
      compactText(entry.beat.speakerName, 80),
      compactText(entry.beat.dialogue, 150),
    ].join(" | ");
  });

  return lines.length > 0 ? lines.join("\n") : "No turns recorded.";
}

function buildClueSections(blueprint: CaseBlueprint, ledger: SessionLedger): string[] {
  const unlocked = new Set(ledger.unlockedClueIds);
  const puzzleRewardId = blueprint.puzzle.unlocksClueId;
  const unlockedClues = blueprint.clues.filter(
    (clue) => unlocked.has(clue.id) && (clue.id !== puzzleRewardId || ledger.puzzleSolved),
  );
  const investigationLockedClues = blueprint.clues.filter(
    (clue) => !unlocked.has(clue.id) && clue.id !== puzzleRewardId,
  );
  const puzzleClue = blueprint.clues.find((clue) => clue.id === puzzleRewardId);

  return [
    "UNLOCKED_CLUES",
    ...(unlockedClues.length > 0
      ? unlockedClues.map((clue) => formatClue(clue, true))
      : ["- None"]),
    "",
    "INVESTIGATION_LOCKED_CLUES",
    ...(investigationLockedClues.length > 0
      ? investigationLockedClues.map((clue) => formatClue(clue, false))
      : ["- None"]),
    "",
    "PUZZLE_GATED_CLUE",
    puzzleClue
      ? `${formatClue(puzzleClue, false)} | puzzleSolved=${ledger.puzzleSolved} | Only /api/puzzle/solve may unlock this clue`
      : "- Unknown puzzle reward",
    "",
  ];
}

function buildContradictionTable(blueprint: CaseBlueprint, ledger: SessionLedger): string[] {
  const verified = new Set(ledger.verifiedContradictionIds);
  const unlocked = new Set(ledger.unlockedClueIds);
  const unverified = blueprint.hiddenTruth.keyContradictions.filter(
    (contradiction) => !verified.has(contradiction.id),
  );

  return [
    "UNVERIFIED_CONTRADICTIONS",
    "ID | Suspect | Clue | Required trigger | Truth",
    ...(unverified.length > 0
      ? unverified.map((contradiction) => {
          const clueState = unlocked.has(contradiction.clueId) ? "clue unlocked" : "clue locked";
          return `${contradiction.id} | ${contradiction.suspectId} | ${contradiction.clueId} | Present ${contradiction.clueId} to ${contradiction.suspectId} (${clueState}) | ${compactText(contradiction.summary, 240)}`;
        })
      : ["- None"]),
    "",
  ];
}

function buildVoiceGuidelines(blueprint: CaseBlueprint): string[] {
  return [
    "SUSPECT_VOICE_GUIDELINES",
    ...blueprint.suspects.map((suspect, index) => {
      const voice = VOICE_GUIDELINES[index % VOICE_GUIDELINES.length];
      return `- ${suspect.name} (${suspect.role}) — Voice: ${voice.label}. ${voice.direction} Public alibi: ${compactText(suspect.publicAlibi, 260)}`;
    }),
    "Keep each suspect's vocabulary, sentence rhythm, and evasion distinct.",
    "",
  ];
}

function buildLedgerSummary(ledger: SessionLedger): string[] {
  const verified =
    ledger.verifiedContradictionIds.length > 0 ? ledger.verifiedContradictionIds.join(", ") : "none";
  const composure = Object.entries(ledger.suspectComposure)
    .map(([suspectId, value]) => `${suspectId}=${value}`)
    .join(", ");

  return [
    "CURRENT_STATE",
    `Turn: ${ledger.turn}`,
    `Puzzle solved: ${ledger.puzzleSolved}`,
    `Verified contradictions: ${verified}`,
    `Composure: ${composure || "none"}`,
    "Recorded statements:",
    ...(ledger.statements.length > 0
      ? [...ledger.statements]
          .sort((left, right) => left.turn - right.turn)
          .slice(-8)
          .map(
            (statement) =>
              `- Turn ${statement.turn} | ${statement.speakerName} (${statement.suspectId}) | ${compactText(statement.quote, 140)}`,
          )
      : ["- None"]),
    "",
  ];
}

export function buildTurnMessages(
  blueprint: CaseBlueprint,
  ledger: SessionLedger,
  input: DirectorTurnInput,
): ChatMessage[] {
  return [
    {
      role: "system",
      content: [
        DIRECTOR_RULES,
        "",
        "Server-authoritative case:",
        JSON.stringify(blueprint),
        "",
        ...buildVoiceGuidelines(blueprint),
      ].join("\n"),
    },
    {
      role: "user",
      content: [
        ...buildLedgerSummary(ledger),
        "CLUE_SECTIONS",
        ...buildClueSections(blueprint, ledger),
        ...buildContradictionTable(blueprint, ledger),
        "COMPACT_TURN_DIGEST",
        buildCompactTurnDigest(ledger),
        "",
        "PLAYER_ACTION",
        JSON.stringify(input),
      ].join("\n"),
    },
  ];
}

export function buildAccusationMessages(
  blueprint: CaseBlueprint,
  ledger: SessionLedger,
  accusation: AccusationInput,
): ChatMessage[] {
  return [
    {
      role: "system",
      content: `You are the Narrator writing the final courtroom epilogue for Step Theater. Return only raw JSON matching the requested schema: ONLY { "explanation": "..." }.
Write a concise 2-4 sentence dramatic courtroom epilogue under 700 characters comparing the accusation with the server-authoritative hidden truth. Do NOT include score, outcome, or any other keys — verdict grading is server-authoritative. Never invent suspect or clue IDs.

Case:\n${JSON.stringify(blueprint)}`,
    },
    {
      role: "user",
      content: JSON.stringify({
        accusation,
        unlockedClueIds: ledger.unlockedClueIds,
        verifiedContradictionIds: ledger.verifiedContradictionIds,
        puzzleSolved: ledger.puzzleSolved,
      }),
    },
  ];
}

export interface ForgePromptOptions {
  maxTurns?: 10 | 15 | 20;
  preferredPuzzleKind?: "auto" | "code_lock" | "switch_board" | "redacted_doc";
}

export function buildForgeMessages(premise: string, options: ForgePromptOptions = {}): ChatMessage[] {
  const targetTurns = options.maxTurns ?? 15;
  const puzzleDirective =
    options.preferredPuzzleKind && options.preferredPuzzleKind !== "auto"
      ? `You MUST use puzzle.kind = "${options.preferredPuzzleKind}".`
      : "Choose exactly one puzzle kind that best fits the premise:";
  return [
    {
      role: "system",
      content: `Compile a playable structured-state noir mystery from one premise. Return only raw JSON matching the requested schema.
Requirements: exactly 3 distinct suspects, 5 to 7 clues, at least 2 clues with startsUnlocked true, exactly 2 key contradictions, maxTurns set to ${targetTurns}, one inline puzzle whose solution is derivable from an unlocked clue, and a culprit that exists in suspects.
Set the top-level theme field exactly to "theme": "custom_noir" for every forged episode, regardless of the premise setting. Never emit maritime_noir, gallery_noir, or train_noir for a forged case.
Every suspectId, clueId, hintClueId, unlocksClueId, and contradiction ID must be internally consistent. The puzzle reward must be locked initially.
hintClueId MUST reference a clue with startsUnlocked: true; unlocksClueId MUST reference a clue with startsUnlocked: false; if puzzle.kind is code_lock or switch_board set redactedLines to null; if puzzle.kind is redacted_doc provide 3 to 5 redactedLines.
Give the three suspects distinct voices, vocabularies, alibis, and reasons to evade.

${puzzleDirective}
- code_lock: solution MUST be EXACTLY 4 numeric digits (0-9, e.g. "0214", NO letters) explicitly derivable from hintClueId; set redactedLines to null; write a prompt that tells the player which clue to read.
- switch_board: solution MUST be EXACTLY 3 binary digits (0 or 1, e.g. "101"); set redactedLines to null; describe the 3 ordered circuits and states in the prompt so the player can derive the 3-bit sequence from hintClueId.
- redacted_doc: solution MUST be EXACTLY 4 uppercase alphanumeric characters (A-Z or 0-9, e.g. "0417" or "C409"); include 3 to 5 redactedLines with id, text, and hiddenStamp; the solution must be assembled from those hidden stamps and hintClueId, while the prompt explains the reveal mechanic without printing the solution.
For every kind, keep the solution server-only, make the hint fair, ensure hintClueId has startsUnlocked: true and hintClueId !== unlocksClueId, ensure unlocksClueId has startsUnlocked: false, and ensure openingScene.choices[].suggestedClueId is null or references a clue with startsUnlocked: true.
Write rich atmospheric English prose. Do not use markdown fences.`,
    },
    {
      role: "user",
      content: JSON.stringify({
        premise,
        ...(options.maxTurns ? { maxTurns: options.maxTurns } : {}),
        ...(options.preferredPuzzleKind && options.preferredPuzzleKind !== "auto"
          ? { preferredPuzzleKind: options.preferredPuzzleKind }
          : {}),
      }),
    },
  ];
}

export type { AccusationResult };
