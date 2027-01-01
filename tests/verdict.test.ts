import { describe, expect, it } from "vitest";
import { getFlagshipCase } from "../src/cases";
import { createInitialLedger, projectPublicCase, type CaseBlueprint } from "../src/lib/schema";
import { gradeAccusation } from "../src/lib/verdict";
import { formatVerdictScorecard, renderVerdictPlaybillSvg } from "../src/lib/verdict-scorecard";

function blueprintWithWitnessContradiction(): CaseBlueprint {
  const blueprint = structuredClone(getFlagshipCase("last-signal-deck-4"));
  blueprint.hiddenTruth.keyContradictions = [
    {
      id: "c1_voss_lift",
      suspectId: "suspect_voss",
      clueId: "clue_burnt_relay",
      summary: "The lift relay disproves Voss's alibi.",
    },
    {
      id: "c2_lind_tape",
      suspectId: "suspect_lind",
      clueId: "clue_otdr_spike",
      summary: "The OTDR tape exposes Lind's side deal.",
    },
  ];
  return blueprint;
}

describe("verdict scoring CEGIS regressions", () => {
  it("awards 100 for full culprit coverage even when a witness contradiction exists", () => {
    const blueprint = blueprintWithWitnessContradiction();
    const ledger = createInitialLedger(blueprint, "session_perfect_culprit");
    const verdict = gradeAccusation(blueprint, ledger, {
      suspectId: "suspect_voss",
      clueIds: ["clue_burnt_relay"],
      motive: "Hide the audit.",
    });

    expect(verdict.score).toBe(100);
    expect(verdict.outcome).toBe("solved");
    expect(verdict.coveredContradictionIds).toEqual(["c1_voss_lift"]);
    expect(verdict.missedContradictionIds).toEqual([]);

    const publicView = projectPublicCase(blueprint, ledger.unlockedClueIds);
    expect(formatVerdictScorecard(publicView, verdict, 4)).toContain("Contradictions pinned: 1/1");
    expect(renderVerdictPlaybillSvg(publicView, verdict, 4)).toContain("CONTRADICTIONS 1/1");
  });

  it("awards zero to a wrong culprit with no supporting evidence", () => {
    const blueprint = getFlagshipCase("last-signal-deck-4");
    const ledger = createInitialLedger(blueprint, "session_wrong_empty");
    const verdict = gradeAccusation(blueprint, ledger, {
      suspectId: "suspect_lind",
      clueIds: [],
      motive: "She hid the tape.",
    });

    expect(verdict.score).toBe(0);
    expect(verdict.outcome).toBe("cold_case");
  });

  it("deduplicates unlocked supporting clue IDs", () => {
    const blueprint = getFlagshipCase("last-signal-deck-4");
    const ledger = createInitialLedger(blueprint, "session_duplicate_clue");
    const verdict = gradeAccusation(blueprint, ledger, {
      suspectId: "suspect_voss",
      clueIds: ["clue_burnt_relay", "clue_burnt_relay"],
      motive: "Hide the audit.",
    });

    expect(verdict.supportingClueIds).toEqual(["clue_burnt_relay"]);
  });

  it("keeps strict score dominance across solved, partial, and cold_case outcomes", () => {
    const blueprint = getFlagshipCase("last-signal-deck-4");
    const ledger = createInitialLedger(blueprint, "session_tier_order");
    const solved = gradeAccusation(blueprint, ledger, {
      suspectId: "suspect_voss",
      clueIds: ["clue_burnt_relay", "clue_micro_shear"],
      motive: "Hide the audit.",
    });
    const partialCorrect = gradeAccusation(blueprint, ledger, {
      suspectId: "suspect_voss",
      clueIds: [],
      motive: "I know Voss did it but lack evidence.",
    });
    const partialWrong = gradeAccusation(blueprint, ledger, {
      suspectId: "suspect_lind",
      clueIds: ["clue_burnt_relay"],
      motive: "The relay implicates her.",
    });
    const coldCase = gradeAccusation(blueprint, ledger, {
      suspectId: "suspect_lind",
      clueIds: [],
      motive: "A guess.",
    });

    expect(solved.outcome).toBe("solved");
    expect(partialCorrect.outcome).toBe("partial");
    expect(partialWrong.outcome).toBe("partial");
    expect(coldCase.outcome).toBe("cold_case");
    expect(solved.score).toBeGreaterThan(partialCorrect.score);
    expect(partialCorrect.score).toBeGreaterThan(partialWrong.score);
    expect(partialWrong.score).toBeGreaterThan(coldCase.score);
  });
});
