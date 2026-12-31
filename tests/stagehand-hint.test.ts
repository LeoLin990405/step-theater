import { describe, expect, it } from "vitest";
import { FLAGSHIP_CASES, getFlagshipCase } from "../src/cases";
import {
  createInitialLedger,
  projectPublicCase,
  type SessionLedger,
  type StageBeat,
} from "../src/lib/schema";
import { getStagehandHint, shouldIlluminateWhisper } from "../src/lib/stagehand-hint";

const blueprint = getFlagshipCase("last-signal-deck-4");
const caseView = projectPublicCase(blueprint);
const baseLedger = createInitialLedger(blueprint, "session_hint_test");

function withHistory(
  ledger: SessionLedger,
  beats: Array<Partial<StageBeat> & { turn: number }>,
): SessionLedger {
  return {
    ...ledger,
    history: beats.map(({ turn, ...beat }) => ({
      turn,
      playerAction: `Scripted turn ${turn}`,
      beat: { ...caseView.openingScene, ...beat },
    })),
  };
}

describe("Task 14 stagehand hints", () => {
  it("gives a deterministic exploration nudge at the opening scene", () => {
    const hint = getStagehandHint(caseView, baseLedger);

    expect(hint).toEqual(getStagehandHint(caseView, baseLedger));
    expect(hint.title).toBe("Read the room");
    expect(hint.whisper).toContain(caseView.suspects[0]!.name);
    expect(hint.whisper).toContain(caseView.clues[0]!.title);
  });

  it("points to an unlocked puzzle and its public hint clue without revealing the answer", () => {
    const ledger = withHistory(
      { ...baseLedger, turn: 2 },
      [{ turn: 0 }, { turn: 1 }, { turn: 2, puzzleTriggered: true }],
    );
    const hint = getStagehandHint(caseView, ledger);
    const hintClue = caseView.clues.find((clue) => clue.id === caseView.puzzle.hintClueId);

    expect(hint.title).toBe("A mechanism waits");
    expect(hint.whisper).toContain(caseView.puzzle.title);
    expect(hint.whisper).toContain(hintClue?.title);
    expect(JSON.stringify(hint)).not.toContain(blueprint.puzzle.solution);
  });

  it("nudges toward an unexamined suspect after the opening exploration", () => {
    const ledger: SessionLedger = {
      ...baseLedger,
      turn: 1,
      statements: [
        {
          turn: 1,
          suspectId: caseView.suspects[0]!.id,
          speakerName: caseView.suspects[0]!.name,
          quote: "I stayed below deck.",
        },
      ],
    };
    const hint = getStagehandHint(caseView, ledger);

    expect(hint.title).toBe("An unexamined alibi");
    expect(hint.whisper).toContain(caseView.suspects[1]!.name);
  });

  it("recognizes a ready-to-accuse board without naming the culprit", () => {
    const ledger: SessionLedger = {
      ...baseLedger,
      turn: 7,
      verifiedContradictionIds: blueprint.hiddenTruth.keyContradictions.map((item) => item.id),
    };
    const hint = getStagehandHint(caseView, ledger);

    expect(hint.title).toBe("The board is blotted with crimson");
    expect(hint.whisper).toContain("accusation");
    expect(JSON.stringify(hint)).not.toContain(blueprint.hiddenTruth.culpritId);
    expect(JSON.stringify(hint)).not.toContain(blueprint.hiddenTruth.realMotive);
  });

  it("never derives hints from server-only truth fields", () => {
    for (const caseBlueprint of FLAGSHIP_CASES) {
      const publicView = projectPublicCase(caseBlueprint);
      const ledger = createInitialLedger(caseBlueprint, `session_${caseBlueprint.id}`);
      const serialized = JSON.stringify(getStagehandHint(publicView, ledger));

      expect(serialized).not.toContain("hiddenTruth");
      expect(serialized).not.toContain("secretTruth");
      expect(serialized).not.toContain("motive");
      expect(serialized).not.toContain("solution");
      expect(serialized).not.toContain(caseBlueprint.hiddenTruth.realMotive);
      expect(serialized).not.toContain(caseBlueprint.hiddenTruth.methodSummary);
      expect(serialized).not.toContain(caseBlueprint.puzzle.solution);
    }
  });

  it("illuminates only after three turns without meaningful progress", () => {
    const stalled = withHistory(
      { ...baseLedger, turn: 3 },
      [{ turn: 0 }, { turn: 1 }, { turn: 2 }, { turn: 3 }],
    );
    const progressing = withHistory(
      { ...baseLedger, turn: 3 },
      [
        { turn: 0 },
        { turn: 1, unlockedClueIds: ["clue_ballast_log"] },
        { turn: 2 },
        { turn: 3 },
      ],
    );

    expect(shouldIlluminateWhisper({ ...baseLedger, turn: 2 })).toBe(false);
    expect(shouldIlluminateWhisper(stalled)).toBe(true);
    expect(shouldIlluminateWhisper(progressing)).toBe(false);
    expect(shouldIlluminateWhisper({ ...stalled, puzzleSolved: true })).toBe(false);
  });
});
