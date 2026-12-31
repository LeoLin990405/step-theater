import type { AccusationResult, CaseBlueprint, SessionLedger } from "./schema";

export type ChatMessage = {
  role: "system" | "user" | "assistant";
  content: string;
};

export interface DirectorTurnInput {
  action: string;
  targetSuspectId?: string;
  presentedClueId?: string;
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
Only emit contradictionVerified when the current action presents the matching unlocked clue to the matching suspect and that contradiction has not already been verified.
Clamp composure deltas to [-35, +15]. Do not re-unlock clues already present in the ledger.`;

export function buildTurnMessages(
  blueprint: CaseBlueprint,
  ledger: SessionLedger,
  input: DirectorTurnInput,
): ChatMessage[] {
  return [
    {
      role: "system",
      content: `${DIRECTOR_RULES}\n\nServer-authoritative case:\n${JSON.stringify(blueprint)}\n\nCurrent ledger:\n${JSON.stringify(ledger)}`,
    },
    {
      role: "user",
      content: JSON.stringify(input),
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
      content: `You are grading the final accusation in Step Theater. Return only raw JSON matching the requested schema.
Compare the accusation with the server-authoritative hidden truth. The verdict may reveal hiddenTruth because the game is over.
Score from 0 to 100. Use outcome solved, partial, or cold_case. Never invent suspect or clue IDs.

Case:\n${JSON.stringify(blueprint)}\n\nLedger:\n${JSON.stringify(ledger)}`,
    },
    {
      role: "user",
      content: JSON.stringify(accusation),
    },
  ];
}

export function buildForgeMessages(premise: string): ChatMessage[] {
  return [
    {
      role: "system",
      content: `Compile a playable structured-state noir mystery from one premise. Return only raw JSON matching the requested schema.
Requirements: exactly 3 distinct suspects, 5 to 7 clues, at least 2 clues with startsUnlocked true, exactly 2 key contradictions, one inline puzzle whose solution is derivable from an unlocked clue, and a culprit that exists in suspects.
Set the top-level theme field exactly to "theme": "custom_noir" for every forged episode, regardless of the premise setting.
Every suspectId, clueId, hintClueId, unlocksClueId, and contradiction ID must be internally consistent. The puzzle reward must be locked initially.
Write rich atmospheric English prose. Do not use markdown fences.`,
    },
    {
      role: "user",
      content: JSON.stringify({ premise }),
    },
  ];
}

export type { AccusationResult };
