import type { AccusationResult, CaseBlueprint, SessionLedger } from "./schema";
import type { AccusationInput } from "./stepfun-prompts";

export function gradeAccusation(
  blueprint: CaseBlueprint,
  ledger: SessionLedger,
  accusation: AccusationInput,
  narrativeExplanation?: string,
): AccusationResult {
  const correctCulprit = accusation.suspectId === blueprint.hiddenTruth.culpritId;
  const supportingClueIds = [
    ...new Set(
      accusation.clueIds.filter((clueId) => ledger.unlockedClueIds.includes(clueId)),
    ),
  ];
  const culpritContradictions = blueprint.hiddenTruth.keyContradictions.filter(
    (contradiction) => contradiction.suspectId === blueprint.hiddenTruth.culpritId,
  );
  const relevantContradictions =
    culpritContradictions.length > 0
      ? culpritContradictions
      : blueprint.hiddenTruth.keyContradictions;
  const covered = relevantContradictions.filter((contradiction) =>
    supportingClueIds.includes(contradiction.clueId),
  );
  const missed = relevantContradictions.filter(
    (contradiction) => !covered.some((item) => item.id === contradiction.id),
  );
  const score = correctCulprit
    ? 60 + Math.round((40 * covered.length) / relevantContradictions.length)
    : covered.length === 0
      ? 0
      : Math.round((35 * covered.length) / relevantContradictions.length);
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
