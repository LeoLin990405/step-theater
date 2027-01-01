export type DramaticAct = "Act I" | "Act II" | "Climax";

export interface ActProgressionInput {
  turn: number;
  maxTurns: number;
  unlockedClueCount: number;
  puzzleSolved: boolean;
  contradictionCount: number;
}

export function getActProgression({
  turn,
  maxTurns,
  unlockedClueCount,
  puzzleSolved,
  contradictionCount,
}: ActProgressionInput): DramaticAct {
  const turnProgress = maxTurns > 0 ? turn / maxTurns : 0;

  if (contradictionCount >= 2 || (puzzleSolved && unlockedClueCount >= 5) || turnProgress >= 0.75) {
    return "Climax";
  }
  if (turn >= 2 || unlockedClueCount >= 3 || puzzleSolved || contradictionCount >= 1) {
    return "Act II";
  }
  return "Act I";
}
