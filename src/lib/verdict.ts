import type { AccusationResult, CaseBlueprint, SessionLedger } from "./schema";
import type { AccusationInput } from "./stepfun-prompts";

export function gradeAccusation(
  blueprint: CaseBlueprint,
  ledger: SessionLedger,
  accusation: AccusationInput,
  narrativeExplanation?: string,
): AccusationResult {
  const correctCulprit = accusation.suspectId === blueprint.hiddenTruth.culpritId;
  const supportingClueIds = accusation.clueIds.filter((clueId) =>
    ledger.unlockedClueIds.includes(clueId),
  );
  const covered = blueprint.hiddenTruth.keyContradictions.filter(
    (contradiction) =>
      contradiction.suspectId === blueprint.hiddenTruth.culpritId &&
      supportingClueIds.includes(contradiction.clueId),
  );
  const missed = blueprint.hiddenTruth.keyContradictions.filter(
    (contradiction) => !covered.some((item) => item.id === contradiction.id),
  );
  const score = Math.min(
    100,
    (correctCulprit ? 60 : 15) +
      Math.round((40 * covered.length) / blueprint.hiddenTruth.keyContradictions.length),
  );
  const outcome: AccusationResult["outcome"] =
    correctCulprit && covered.length > 0
      ? "solved"
      : correctCulprit || covered.length > 0
        ? "partial"
        : "cold_case";
  const culpritName =
    blueprint.suspects.find((suspect) => suspect.id === blueprint.hiddenTruth.culpritId)?.name ??
    "another suspect";
  const fallbackExplanation = correctCulprit
    ? `The evidence supports your accusation. ${blueprint.hiddenTruth.methodSummary}`
    : `The trail leads instead to ${culpritName}. ${blueprint.hiddenTruth.methodSummary}`;

  return {
    outcome,
    accusedSuspectId: accusation.suspectId,
    culpritId: blueprint.hiddenTruth.culpritId,
    correctCulprit,
    score,
    supportingClueIds,
    coveredContradictionIds: covered.map((item) => item.id),
    missedContradictionIds: missed.map((item) => item.id),
    explanation: narrativeExplanation?.trim() || fallbackExplanation,
    hiddenTruth: structuredClone(blueprint.hiddenTruth),
  };
}
