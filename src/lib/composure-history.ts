import type { PublicCaseView, SessionLedger } from "./schema";

export interface ComposurePoint {
  turn: number;
  composure: number;
  delta: number;
  cracked: boolean;
}

function clamp(value: number, low: number, high: number): number {
  return Math.max(low, Math.min(high, value));
}

function netDeltaForSuspect(
  deltas: ReadonlyArray<{ suspectId: string; delta: number }>,
  suspectId: string,
): number {
  let rawSum = 0;
  let seen = false;
  for (const item of deltas) {
    if (item.suspectId === suspectId) {
      rawSum += item.delta;
      seen = true;
    }
  }
  return seen ? clamp(rawSum, -35, 15) : 0;
}

/**
 * Reconstructs a suspect's turn-by-turn composure trajectory purely from
 * public case initialComposure and ledger history (zero extra storage fields).
 */
export function computeSuspectComposureHistory(
  suspect: PublicCaseView["suspects"][number],
  ledger: SessionLedger,
): ComposurePoint[] {
  let current = clamp(suspect.initialComposure, 0, 100);
  const points: ComposurePoint[] = [
    { turn: 0, composure: current, delta: 0, cracked: false },
  ];

  const sortedHistory = [...ledger.history]
    .filter((entry) => entry.turn > 0)
    .sort((left, right) => left.turn - right.turn);

  for (const entry of sortedHistory) {
    const appliedDelta = netDeltaForSuspect(entry.beat.composureDeltas, suspect.id);
    const next = clamp(current + appliedDelta, 0, 100);
    const actualDelta = next - current;
    const cracked =
      actualDelta <= -10 || entry.beat.contradictionVerified?.suspectId === suspect.id;
    current = next;
    points.push({
      turn: entry.turn,
      composure: current,
      delta: actualDelta,
      cracked,
    });
  }

  return points;
}

/**
 * Returns the latest turn's non-zero composure delta per suspect (if any).
 */
export function getLatestComposureDeltas(
  caseView: PublicCaseView,
  ledger: SessionLedger,
): Record<string, number> {
  const result: Record<string, number> = {};
  for (const suspect of caseView.suspects) {
    const points = computeSuspectComposureHistory(suspect, ledger);
    const latest = points.at(-1);
    if (latest && latest.turn > 0 && latest.delta !== 0) {
      result[suspect.id] = latest.delta;
    }
  }
  return result;
}
