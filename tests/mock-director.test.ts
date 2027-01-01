import { describe, expect, it } from "vitest";
import { getFlagshipCase } from "../src/cases";
import { runMockAccusation, runMockForge, runMockTurn } from "../src/lib/mock-director";
import { CaseBlueprintSchema, createInitialLedger } from "../src/lib/schema";

describe("deterministic mock director", () => {
  it("verifies a real suspect + clue contradiction", () => {
    const blueprint = getFlagshipCase("last-signal-deck-4");
    const ledger = createInitialLedger(blueprint, "mock_real");
    const beat = runMockTurn(blueprint, ledger, {
      action: "Present the burnt relay slip to Voss",
      targetSuspectId: "suspect_voss",
      presentedClueId: "clue_burnt_relay",
    });

    expect(beat.contradictionVerified).toMatchObject({
      contradictionId: "c1_voss_lift",
      suspectId: "suspect_voss",
      clueId: "clue_burnt_relay",
    });
    expect(beat.interjection).toMatchObject({
      suspectId: "suspect_lind",
      speakerName: "Dr. Clara Lind",
    });
    expect(beat.interjection?.suspectId).not.toBe(beat.speakerId);
    expect(beat.interjection?.line.length).toBeLessThanOrEqual(220);
  });

  it("emits an ensemble interjection when composure drops sharply", () => {
    const blueprint = getFlagshipCase("last-signal-deck-4");
    const ledger = { ...createInitialLedger(blueprint, "mock_sharp_drop"), turn: 3 };
    const beat = runMockTurn(blueprint, ledger, {
      action: "Press Voss on the rewritten log",
      targetSuspectId: "suspect_voss",
    });

    expect(beat.composureDeltas).toEqual([{ suspectId: "suspect_voss", delta: -25 }]);
    expect(beat.interjection).toBeDefined();
    expect(beat.interjection?.suspectId).not.toBe("suspect_voss");
  });

  it("does not fire a false contradiction for an unrelated clue", () => {
    const blueprint = getFlagshipCase("last-signal-deck-4");
    const ledger = createInitialLedger(blueprint, "mock_false");
    const beat = runMockTurn(blueprint, ledger, {
      action: "Ask Voss about the OTDR spike",
      targetSuspectId: "suspect_voss",
      presentedClueId: "clue_otdr_spike",
    });

    expect(beat.contradictionVerified).toBeUndefined();
  });

  it("is deterministic for the same ledger and input", () => {
    const blueprint = getFlagshipCase("velvet-auction");
    const ledger = createInitialLedger(blueprint, "mock_deterministic");
    const input = { action: "Question Elena", targetSuspectId: "suspect_elena" };

    expect(runMockTurn(blueprint, ledger, input)).toEqual(runMockTurn(blueprint, ledger, input));
  });

  it("grades accusations against hidden truth only at verdict time", () => {
    const blueprint = getFlagshipCase("last-signal-deck-4");
    const ledger = createInitialLedger(blueprint, "mock_verdict");
    const solved = runMockAccusation(blueprint, ledger, {
      suspectId: "suspect_voss",
      clueIds: ["clue_burnt_relay"],
      motive: "He cut the cable to hide the ballast audit.",
    });
    const coldCase = runMockAccusation(blueprint, ledger, {
      suspectId: "suspect_lind",
      clueIds: [],
      motive: "She was hiding a tape.",
    });

    expect(solved).toMatchObject({ outcome: "solved", correctCulprit: true, culpritId: "suspect_voss" });
    expect(solved.hiddenTruth).toEqual(blueprint.hiddenTruth);
    expect(coldCase).toMatchObject({ outcome: "cold_case", correctCulprit: false });
  });

  it("forges a valid deterministic custom blueprint", () => {
    const premise = "A poisoned espresso during a chess tiebreak in Prague.";
    const first = runMockForge(premise);
    const second = runMockForge(premise);

    expect(first).toEqual(second);
    expect(() => CaseBlueprintSchema.parse(first)).not.toThrow();
    expect(first.premise).toBe(premise);
    expect(first.theme).toBe("custom_noir");
  });
});
