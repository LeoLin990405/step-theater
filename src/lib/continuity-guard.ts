import { StageBeatSchema, type CaseBlueprint, type SessionLedger, type StageBeat } from "./schema";
import { redactLeakedSecrets } from "./secret-leak-guard";

export interface ContinuityGuardResult {
  sanitizedBeat: StageBeat;
  nextLedger: SessionLedger;
  violations: string[];
}

export class ContinuityGuardError extends Error {
  constructor(message = "Director returned an invalid stage beat") {
    super(message);
    this.name = "ContinuityGuardError";
  }
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function applyContinuityGuard(
  blueprint: CaseBlueprint,
  ledger: SessionLedger,
  rawBeat: StageBeat,
  playerAction: string,
  presentedClueId?: string,
  targetSuspectId?: string,
): ContinuityGuardResult {
  const parsed = StageBeatSchema.safeParse(rawBeat);
  if (!parsed.success) {
    throw new ContinuityGuardError();
  }

  const violations: string[] = [];
  const sanitizedBeat: StageBeat = structuredClone(parsed.data);
  const nextLedger: SessionLedger = {
    ...ledger,
    unlockedClueIds: [...ledger.unlockedClueIds],
    verifiedContradictionIds: [...ledger.verifiedContradictionIds],
    suspectComposure: { ...ledger.suspectComposure },
    statements: [...ledger.statements],
    history: [...ledger.history],
  };

  const redactField = (field: string, text: string): string => {
    const result = redactLeakedSecrets(text, blueprint, ledger.puzzleSolved);
    if (result.leaked.length > 0) {
      violations.push(`secretLeakGuard: redacted ${result.leaked.join(", ")} in ${field}`);
    }
    return result.sanitized;
  };

  sanitizedBeat.dialogue = redactField("dialogue", sanitizedBeat.dialogue);
  sanitizedBeat.stageDirection = redactField("stageDirection", sanitizedBeat.stageDirection);
  if (sanitizedBeat.recordedStatement) {
    sanitizedBeat.recordedStatement.quote = redactField(
      "recordedStatement.quote",
      sanitizedBeat.recordedStatement.quote,
    );
  }
  if (sanitizedBeat.interjection) {
    sanitizedBeat.interjection.line = redactField(
      "interjection.line",
      sanitizedBeat.interjection.line,
    );
  }

  const clueIds = new Set(blueprint.clues.map((clue) => clue.id));
  const suspectIds = new Set(blueprint.suspects.map((suspect) => suspect.id));
  const suspectById = new Map(blueprint.suspects.map((suspect) => [suspect.id, suspect]));
  const unlockedBefore = new Set(ledger.unlockedClueIds);
  const unlockedAfter = new Set(ledger.unlockedClueIds);
  const newlyUnlocked: string[] = [];
  let acceptedPresentedClueId: string | undefined;
  const acceptedTargetSuspectId =
    targetSuspectId && suspectIds.has(targetSuspectId) ? targetSuspectId : undefined;

  if (presentedClueId) {
    if (!clueIds.has(presentedClueId)) {
      violations.push(`presentedClueId: unknown clue ${presentedClueId}`);
    } else if (!unlockedBefore.has(presentedClueId)) {
      violations.push(`presentedClueId: clue ${presentedClueId} is not unlocked`);
    } else {
      acceptedPresentedClueId = presentedClueId;
    }
  }

  for (const clueId of sanitizedBeat.unlockedClueIds) {
    if (!clueIds.has(clueId)) {
      violations.push(`unlockedClueIds: unknown clue ${clueId}`);
      continue;
    }
    if (clueId === blueprint.puzzle.unlocksClueId && !ledger.puzzleSolved) {
      violations.push(
        `unlockedClueIds: puzzle reward ${clueId} cannot unlock before puzzle is solved`,
      );
      continue;
    }
    if (unlockedAfter.has(clueId)) {
      violations.push(`unlockedClueIds: clue ${clueId} is already unlocked`);
      continue;
    }
    unlockedAfter.add(clueId);
    newlyUnlocked.push(clueId);
  }

  sanitizedBeat.unlockedClueIds = newlyUnlocked;
  nextLedger.unlockedClueIds = [...unlockedAfter];

  if (sanitizedBeat.speakerId !== "narrator" && !suspectIds.has(sanitizedBeat.speakerId)) {
    violations.push(`speakerId: unknown suspect ${sanitizedBeat.speakerId}`);
    sanitizedBeat.speakerId = "narrator";
  }
  sanitizedBeat.speakerName =
    sanitizedBeat.speakerId === "narrator"
      ? "Narrator"
      : (suspectById.get(sanitizedBeat.speakerId)?.name ?? "Narrator");

  const interjection = sanitizedBeat.interjection;
  if (interjection) {
    if (!suspectIds.has(interjection.suspectId)) {
      violations.push(`interjection: unknown suspect ${interjection.suspectId}`);
      sanitizedBeat.interjection = undefined;
    } else if (interjection.suspectId === sanitizedBeat.speakerId) {
      violations.push("interjection: suspect cannot interject as the current speaker");
      sanitizedBeat.interjection = undefined;
    } else {
      interjection.speakerName = suspectById.get(interjection.suspectId)?.name ?? "Suspect";
    }
  }

  const rawContradiction = sanitizedBeat.contradictionVerified;
  if (rawContradiction) {
    const contradictions = blueprint.hiddenTruth.keyContradictions;
    const byId = contradictions.find((item) => item.id === rawContradiction.contradictionId);
    const matched =
      byId &&
      byId.suspectId === rawContradiction.suspectId &&
      byId.clueId === rawContradiction.clueId
        ? byId
        : contradictions.find(
            (item) =>
              item.suspectId === rawContradiction.suspectId &&
              item.clueId === rawContradiction.clueId,
          );

    if (!matched) {
      violations.push("contradictionVerified: no matching hidden contradiction");
      sanitizedBeat.contradictionVerified = undefined;
    } else if (!suspectIds.has(matched.suspectId)) {
      violations.push("contradictionVerified: unknown suspect");
      sanitizedBeat.contradictionVerified = undefined;
    } else if (!unlockedBefore.has(matched.clueId)) {
      violations.push("contradictionVerified: clue is not unlocked");
      sanitizedBeat.contradictionVerified = undefined;
    } else if (acceptedPresentedClueId !== matched.clueId) {
      violations.push("contradictionVerified: matching clue was not presented in this action");
      sanitizedBeat.contradictionVerified = undefined;
    } else if (acceptedTargetSuspectId !== matched.suspectId) {
      violations.push("contradictionVerified: matching suspect was not addressed in this action");
      sanitizedBeat.contradictionVerified = undefined;
    } else if (nextLedger.verifiedContradictionIds.includes(matched.id)) {
      violations.push("contradictionVerified: contradiction was already verified");
      sanitizedBeat.contradictionVerified = undefined;
    } else {
      sanitizedBeat.contradictionVerified = {
        contradictionId: matched.id,
        suspectId: matched.suspectId,
        clueId: matched.clueId,
        explanation: rawContradiction.explanation,
      };
      nextLedger.verifiedContradictionIds.push(matched.id);
    }
  }

  const aggregatedDeltas = new Map<string, { rawSum: number; count: number }>();
  for (const rawDelta of sanitizedBeat.composureDeltas) {
    if (!suspectIds.has(rawDelta.suspectId)) {
      violations.push(`composureDeltas: unknown suspect ${rawDelta.suspectId}`);
      continue;
    }
    const existing = aggregatedDeltas.get(rawDelta.suspectId);
    if (existing) {
      existing.rawSum += rawDelta.delta;
      existing.count += 1;
    } else {
      aggregatedDeltas.set(rawDelta.suspectId, { rawSum: rawDelta.delta, count: 1 });
    }
  }

  const validDeltas: StageBeat["composureDeltas"] = [];
  for (const [suspectId, entry] of aggregatedDeltas.entries()) {
    if (entry.count > 1) {
      violations.push(`composureDeltas: merged ${entry.count} deltas for suspect ${suspectId}`);
    }
    const delta = clamp(Math.round(entry.rawSum), -35, 15);
    if (entry.rawSum < -35 || entry.rawSum > 15) {
      violations.push(
        `composureDeltas: suspect ${suspectId} delta ${entry.rawSum} clamped to ${delta}`,
      );
    }
    const current =
      nextLedger.suspectComposure[suspectId] ??
      suspectById.get(suspectId)?.initialComposure ??
      0;
    nextLedger.suspectComposure[suspectId] = clamp(current + delta, 0, 100);
    validDeltas.push({ suspectId, delta });
  }
  sanitizedBeat.composureDeltas = validDeltas;

  const validChoices: NonNullable<StageBeat["choices"]> = [];
  const choiceIds = new Set<string>();
  for (const choice of sanitizedBeat.choices) {
    if (choice.targetSuspectId && !suspectIds.has(choice.targetSuspectId)) {
      violations.push(`choices: unknown suspect ${choice.targetSuspectId}`);
      continue;
    }
    if (
      choice.suggestedClueId &&
      (!clueIds.has(choice.suggestedClueId) || !unlockedAfter.has(choice.suggestedClueId))
    ) {
      violations.push(`choices: unavailable clue ${choice.suggestedClueId}`);
      continue;
    }
    if (choiceIds.has(choice.id)) {
      violations.push(`choices: duplicate choice ${choice.id}`);
      continue;
    }
    choiceIds.add(choice.id);
    validChoices.push(choice);
    if (validChoices.length === 3) break;
  }

  let fallbackIndex = 1;
  for (const suspect of blueprint.suspects) {
    if (validChoices.length >= 2) break;
    if (validChoices.some((choice) => choice.targetSuspectId === suspect.id)) continue;
    let id = `fallback_choice_${fallbackIndex}`;
    while (choiceIds.has(id)) {
      fallbackIndex += 1;
      id = `fallback_choice_${fallbackIndex}`;
    }
    fallbackIndex += 1;
    choiceIds.add(id);
    validChoices.push({
      id,
      label: `Question ${suspect.name}`,
      targetSuspectId: suspect.id,
    });
  }
  sanitizedBeat.choices = validChoices;

  const statement = sanitizedBeat.recordedStatement;
  if (statement) {
    if (!suspectIds.has(statement.suspectId)) {
      violations.push(`recordedStatement: unknown suspect ${statement.suspectId}`);
      sanitizedBeat.recordedStatement = undefined;
    } else {
      nextLedger.statements.push({
        turn: ledger.turn + 1,
        suspectId: statement.suspectId,
        speakerName: suspectById.get(statement.suspectId)?.name ?? "Suspect",
        quote: statement.quote,
      });
    }
  }

  const nextTurn = ledger.turn + 1;
  nextLedger.turn = nextTurn;
  nextLedger.history.push({
    turn: nextTurn,
    playerAction,
    ...(acceptedPresentedClueId ? { presentedClueId: acceptedPresentedClueId } : {}),
    beat: sanitizedBeat,
  });

  return { sanitizedBeat, nextLedger, violations };
}
