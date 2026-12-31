import type { CaseBlueprint, PublicCaseSummary } from "../lib/schema";
import { lastSignalDeck4 } from "./last-signal-deck-4";
import { midnightSleeper } from "./midnight-sleeper";
import { velvetAuction } from "./velvet-auction";

export const FLAGSHIP_CASES = [lastSignalDeck4, velvetAuction, midnightSleeper] as const;

export function getFlagshipCase(id: string): CaseBlueprint {
  const blueprint = FLAGSHIP_CASES.find((item) => item.id === id);
  if (!blueprint) {
    throw new Error(`Unknown flagship case: ${id}`);
  }
  return blueprint;
}

export function listFlagshipSummaries(): PublicCaseSummary[] {
  return FLAGSHIP_CASES.map((blueprint) => ({
    id: blueprint.id,
    title: blueprint.title,
    subtitle: blueprint.subtitle,
    setting: blueprint.setting,
    theme: blueprint.theme,
    maxTurns: blueprint.maxTurns,
    suspectCount: blueprint.suspects.length,
    clueCount: blueprint.clues.length,
    estimatedMinutes: 5,
  }));
}
