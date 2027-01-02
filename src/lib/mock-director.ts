import {
  CaseBlueprintSchema,
  type AccusationResult,
  type CaseBlueprint,
  type SessionLedger,
  type StageBeat,
} from "./schema";
import type { AccusationInput, DirectorTurnInput } from "./stepfun-prompts";
import { gradeAccusation } from "./verdict";

export function runMockTurn(
  blueprint: CaseBlueprint,
  ledger: SessionLedger,
  input: DirectorTurnInput,
): StageBeat {
  const requestedSuspect = blueprint.suspects.find((suspect) => suspect.id === input.targetSuspectId);
  const suspect = requestedSuspect ?? blueprint.suspects[ledger.turn % blueprint.suspects.length]!;
  const suspectIndex = blueprint.suspects.findIndex((item) => item.id === suspect.id);
  const nextSuspect = blueprint.suspects[(suspectIndex + 1) % blueprint.suspects.length]!;
  const finalSuspect = blueprint.suspects[(suspectIndex + 2) % blueprint.suspects.length]!;
  const presentedClue = blueprint.clues.find((clue) => clue.id === input.presentedClueId);
  const contradiction =
    requestedSuspect && presentedClue && ledger.unlockedClueIds.includes(presentedClue.id)
      ? blueprint.hiddenTruth.keyContradictions.find(
          (item) =>
            item.suspectId === requestedSuspect.id &&
            item.clueId === presentedClue.id &&
            !ledger.verifiedContradictionIds.includes(item.id),
        )
      : undefined;
  const progressiveClue = blueprint.clues.find(
    (clue) =>
      !clue.startsUnlocked &&
      clue.id !== blueprint.puzzle.unlocksClueId &&
      !ledger.unlockedClueIds.includes(clue.id),
  );
  const newlyUnlocked = ledger.turn === 0 && progressiveClue ? [progressiveClue.id] : [];
  const suggestedClueId =
    ledger.unlockedClueIds.find((clueId) => clueId !== input.presentedClueId) ??
    blueprint.clues.find((clue) => clue.startsUnlocked)?.id;
  const hasStatement = ledger.statements.some((statement) => statement.suspectId === suspect.id);
  const stance = input.stance ?? "measured";
  const sharpComposureDrop = Boolean(contradiction) || (ledger.turn > 0 && ledger.turn % 3 === 0);
  const composureDelta =
    stance === "press"
      ? sharpComposureDrop
        ? -30
        : -10
      : stance === "empathetic"
        ? sharpComposureDrop
          ? -15
          : 5
        : sharpComposureDrop
          ? -25
          : -5;
  const interjectionSuspect = ledger.turn % 2 === 0 ? nextSuspect : finalSuspect;
  const interjectionLine = contradiction
    ? "That relay was silent a moment ago. Silence is not the same as proof."
    : "You are all speaking carefully now. That is usually when the room knows something.";
  const stanceStageDirection =
    stance === "press"
      ? "The questioning sharpens; chairs scrape softly as eyes fix on the ledger."
      : stance === "empathetic"
        ? "Your tone lowers to a quiet confidence. The room exhales, just slightly."
        : "A measured silence follows the question; everyone listens for what is not said.";

  return {
    mood: contradiction ? "revelation" : "tension",
    locationLabel: presentedClue?.location ?? "The crime scene",
    stageDirection: contradiction
      ? "The papers stop moving. Even the room seems to hold its breath."
      : stanceStageDirection,
    speakerId: suspect.id,
    speakerName: suspect.name,
    dialogue: contradiction
      ? `That should not be possible. ${suspect.publicAlibi}`
      : suspect.publicAlibi,
    ...(sharpComposureDrop
      ? {
          interjection: {
            suspectId: interjectionSuspect.id,
            speakerName: interjectionSuspect.name,
            line: interjectionLine,
          },
        }
      : {}),
    ...(!hasStatement
      ? { recordedStatement: { suspectId: suspect.id, quote: suspect.publicAlibi } }
      : {}),
    unlockedClueIds: newlyUnlocked,
    puzzleTriggered:
      !ledger.puzzleSolved &&
      ledger.turn >= 1 &&
      ledger.unlockedClueIds.includes(blueprint.puzzle.hintClueId),
    ...(contradiction
      ? {
          contradictionVerified: {
            contradictionId: contradiction.id,
            suspectId: contradiction.suspectId,
            clueId: contradiction.clueId,
            explanation: contradiction.summary,
          },
        }
      : {}),
    composureDeltas: [{ suspectId: suspect.id, delta: composureDelta }],
    choices: [
      {
        id: `mock_ask_${nextSuspect.id}`,
        label: `Question ${nextSuspect.name}`,
        targetSuspectId: nextSuspect.id,
        ...(suggestedClueId ? { suggestedClueId } : {}),
      },
      {
        id: `mock_ask_${finalSuspect.id}`,
        label: `Press ${finalSuspect.name} on the timeline`,
        targetSuspectId: finalSuspect.id,
      },
    ],
  };
}

export function runMockAccusation(
  blueprint: CaseBlueprint,
  ledger: SessionLedger,
  accusation: AccusationInput,
): AccusationResult {
  return gradeAccusation(blueprint, ledger, accusation);
}

export function runMockForge(
  premise: string,
  options: { maxTurns?: 10 | 15 | 20; preferredPuzzleKind?: "auto" | "code_lock" | "switch_board" | "redacted_doc" } = {},
): CaseBlueprint {
  const puzzleKind =
    options.preferredPuzzleKind && options.preferredPuzzleKind !== "auto"
      ? options.preferredPuzzleKind
      : "code_lock";
  const puzzle =
    puzzleKind === "switch_board"
      ? {
          id: "custom_puzzle_breaker",
          title: "Backstage Fuse Panel",
          prompt: "Set Main ON, Vault OFF, and East Corridor ON according to the 19:47 isolation log.",
          kind: "switch_board" as const,
          solution: "101",
          hintClueId: "custom_clue_timestamp",
          unlocksClueId: "custom_clue_provenance",
        }
      : puzzleKind === "redacted_doc"
        ? {
            id: "custom_puzzle_manifest",
            title: "UV Provenance Dossier",
            prompt: "Toggle the UV lamp and enter the four-digit timestamp revealed across the redacted stamps.",
            kind: "redacted_doc" as const,
            solution: "1947",
            hintClueId: "custom_clue_timestamp",
            unlocksClueId: "custom_clue_provenance",
            redactedLines: [
              { id: "line_hour", text: "Vault telemetry cut · hour stamp", hiddenStamp: "HOUR 19" },
              { id: "line_min", text: "Service relay trip · minute stamp", hiddenStamp: "MIN 47" },
              { id: "line_bay", text: "Catalog corridor camera offline", hiddenStamp: "BAY 02" },
            ],
          }
        : {
            id: "custom_puzzle_relay",
            title: "Service Relay Code",
            prompt: "Enter the four-digit 24-hour timestamp that isolated the service circuit.",
            kind: "code_lock" as const,
            solution: "1947",
            hintClueId: "custom_clue_timestamp",
            unlocksClueId: "custom_clue_provenance",
          };

  return CaseBlueprintSchema.parse({
    id: "custom-noir-commission",
    title: "The Custom Commission",
    subtitle: "Custom noir · One-sentence premise",
    setting: `A private commission becomes a locked-room mystery. The premise: "${premise}"`,
    premise,
    theme: "custom_noir",
    maxTurns: options.maxTurns ?? 15,
    openingScene: {
      mood: "velvet",
      locationLabel: "The private viewing room",
      stageDirection: "A single lamp pools warm light over an object that should not be there.",
      speakerId: "narrator",
      speakerName: "Narrator",
      dialogue: "By the time the room was locked, the truth had already changed hands.",
      unlockedClueIds: [],
      puzzleTriggered: false,
      composureDeltas: [],
      choices: [
        {
          id: "custom_open_curator",
          label: "Question the curator",
          targetSuspectId: "suspect_curator",
          suggestedClueId: "custom_clue_timestamp",
        },
        {
          id: "custom_open_guard",
          label: "Question the guard",
          targetSuspectId: "suspect_guard",
          suggestedClueId: "custom_clue_glass",
        },
      ],
    },
    suspects: [
      {
        id: "suspect_curator",
        name: "Mara Voss",
        role: "Curator",
        portraitSeed: "custom-curator",
        initialComposure: 82,
        publicAlibi: "Mara says she remained in the catalog room all evening.",
        secretTruth: "Mara moved the object during a staged power fluctuation.",
        motive: "She needed to conceal an irregular provenance sale.",
      },
      {
        id: "suspect_conservator",
        name: "Theo Lin",
        role: "Conservator",
        portraitSeed: "custom-conservator",
        initialComposure: 67,
        publicAlibi: "Theo says he was testing a solvent at the workbench.",
        secretTruth: "Theo altered a repair log to hide an unrelated mistake.",
        motive: "He feared the investigation would expose his negligence.",
      },
      {
        id: "suspect_guard",
        name: "Iris Vale",
        role: "Security Guard",
        portraitSeed: "custom-guard",
        initialComposure: 54,
        publicAlibi: "Iris says the service door stayed locked until the alarm.",
        secretTruth: "Iris left a service key in the catalog room for Mara.",
        motive: "Mara paid her to look away.",
      },
    ],
    clues: [
      {
        id: "custom_clue_timestamp",
        title: "19:47 Timestamp",
        summary: "A controller log isolates the service circuit at 19:47 for four minutes.",
        location: "Security console",
        startsUnlocked: true,
      },
      {
        id: "custom_clue_glass",
        title: "Fresh Glass Dust",
        summary: "Fine glass dust on the catalog latch matches the object's cracked display case.",
        location: "Catalog room latch",
        startsUnlocked: true,
        contradicts: {
          suspectId: "suspect_curator",
          claimKeyword: "never entered the display room",
        },
      },
      {
        id: "custom_clue_ledger",
        title: "Altered Provenance Ledger",
        summary: "Mara's initials appear beneath a provenance entry rewritten after 19:40.",
        location: "Catalog room desk",
        startsUnlocked: false,
      },
      {
        id: "custom_clue_provenance",
        title: "Service-Door Provenance",
        summary: "A service-door reader places Mara inside the display room at 19:48.",
        location: "Backstage fuse box",
        startsUnlocked: false,
        contradicts: {
          suspectId: "suspect_curator",
          claimKeyword: "stayed in the catalog room all evening",
        },
      },
      {
        id: "custom_clue_fiber",
        title: "Conservator's Fiber",
        summary: "A solvent-stained fiber ties Theo to the workbench, not the display room.",
        location: "Conservation bench",
        startsUnlocked: false,
      },
      {
        id: "custom_clue_roster",
        title: "Guard Duty Roster",
        summary: "Iris swapped her corridor beat for the catalog room at 19:45.",
        location: "Security office",
        startsUnlocked: false,
      },
    ],
    puzzle,
    hiddenTruth: {
      culpritId: "suspect_curator",
      realMotive: "Mara moved the object to conceal an irregular provenance sale.",
      methodSummary: "She used Iris's key during the 19:47 service isolation and rewrote the ledger afterward.",
      keyContradictions: [
        {
          id: "custom_c1_glass",
          suspectId: "suspect_curator",
          clueId: "custom_clue_glass",
          summary: "Glass dust places Mara at the display case she claimed never to enter.",
        },
        {
          id: "custom_c2_door",
          suspectId: "suspect_curator",
          clueId: "custom_clue_provenance",
          summary: "The service reader disproves Mara's catalog-room alibi.",
        },
      ],
    },
  });
}
