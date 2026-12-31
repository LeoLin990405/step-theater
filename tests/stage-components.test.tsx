import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { AccusationModal } from "../src/components/AccusationModal";
import { EvidenceLedger } from "../src/components/EvidenceLedger";
import { InlinePuzzleCard } from "../src/components/InlinePuzzleCard";
import { StageViewport } from "../src/components/StageViewport";
import { VerdictPlaybill } from "../src/components/VerdictPlaybill";
import { getFlagshipCase } from "../src/cases";
import { runMockAccusation } from "../src/lib/mock-director";
import { createInitialLedger, projectPublicCase } from "../src/lib/schema";
import { createReplaySession } from "../src/lib/storage";

const blueprint = getFlagshipCase("last-signal-deck-4");
const caseView = projectPublicCase(blueprint);
const ledger = createInitialLedger(blueprint, "session_stage_test");

describe("Task 6 stage components", () => {
  it("renders a playscript stage with mood, composure, and no chat-bubble roles", () => {
    const markup = renderToStaticMarkup(
      <StageViewport
        beat={caseView.openingScene}
        suspects={caseView.suspects}
        composure={ledger.suspectComposure}
      />,
    );

    expect(markup).toContain('data-mood="storm"');
    expect(markup).toContain("At 02:14 GMT");
    expect(markup).toContain("Henrik Voss");
    expect(markup).toContain("82%");
    expect(markup).not.toContain('role="log"');
    expect(markup).not.toContain("assistant");
  });

  it("renders the contradiction flash as a dismissible top banner", () => {
    const markup = renderToStaticMarkup(
      <StageViewport
        beat={caseView.openingScene}
        suspects={caseView.suspects}
        composure={ledger.suspectComposure}
        contradictionFlash={{
          contradictionId: "c1_voss_lift",
          suspectId: "suspect_voss",
          clueId: "clue_burnt_relay",
          explanation: "The relay slip places Voss on Deck 4.",
        }}
        onDismissContradiction={() => undefined}
      />,
    );

    expect(markup).toContain('data-contradiction-banner="true"');
    expect(markup).toContain("Dismiss");
    expect(markup).not.toContain("contradiction-flash absolute");
  });

  it("renders tactile clue slips and supports a selected clue", () => {
    const markup = renderToStaticMarkup(
      <EvidenceLedger
        caseView={caseView}
        ledger={ledger}
        selectedClueId="clue_burnt_relay"
        onSelectClue={() => undefined}
      />,
    );

    expect(markup).toContain("Burnt Lift Relay Slip");
    expect(markup).toContain("02:11 GMT");
    expect(markup).toContain('aria-pressed="true"');
    expect(markup).toContain("Evidence ledger");
  });

  it("renders both inline puzzle kinds without revealing solutions", () => {
    const codeLock = renderToStaticMarkup(
      <InlinePuzzleCard puzzle={caseView.puzzle} onSolve={async () => ({ solved: true, message: "Open" })} />,
    );
    const velvet = projectPublicCase(getFlagshipCase("velvet-auction"));
    const switchBoard = renderToStaticMarkup(
      <InlinePuzzleCard puzzle={velvet.puzzle} onSolve={async () => ({ solved: true, message: "Open" })} />,
    );

    expect(codeLock).toContain("Relay Override Dial");
    expect(codeLock).toContain('inputMode="numeric"');
    expect(codeLock).not.toContain("0214");
    expect(switchBoard).toContain("Blackout Fuse-Box Sequence");
    expect(switchBoard).toContain("Main");
    expect(switchBoard).toContain("Vault");
    expect(switchBoard).toContain("East corridor");
    expect(switchBoard).not.toContain("101");
  });

  it("renders an accessible accusation dialog with suspect and evidence controls", () => {
    const markup = renderToStaticMarkup(
      <AccusationModal
        open
        caseView={caseView}
        onClose={() => undefined}
        onSubmit={async () => undefined}
      />,
    );

    expect(markup).toContain('role="dialog"');
    expect(markup).toContain("Name the culprit");
    expect(markup).toContain("Henrik Voss");
    expect(markup).toContain("Supporting clues");
  });

  it("renders the final verdict playbill with culprit and explanation", () => {
    const verdict = runMockAccusation(blueprint, ledger, {
      suspectId: "suspect_voss",
      clueIds: ["clue_burnt_relay"],
      motive: "Hide the audit.",
    });
    const markup = renderToStaticMarkup(
      <VerdictPlaybill
        verdict={verdict}
        caseView={caseView}
        onReplay={() => undefined}
        onHome={() => undefined}
      />,
    );

    expect(markup).toContain("Solved");
    expect(markup).toContain("Henrik Voss");
    expect(markup).toContain("The evidence supports your accusation");
    expect(markup).toContain("Return to playbill");
  });

  it("does not instantiate audio during server rendering", () => {
    const onSolve = vi.fn(async () => ({ solved: false, message: "No" }));
    expect(() =>
      renderToStaticMarkup(<InlinePuzzleCard puzzle={caseView.puzzle} onSolve={onSolve} />),
    ).not.toThrow();
    expect(onSolve).not.toHaveBeenCalled();
  });

  it("replays with only initially unlocked clues", () => {
    const progressed = projectPublicCase(blueprint, [
      "clue_burnt_relay",
      "clue_otdr_spike",
      "clue_micro_shear",
    ]);
    const replay = createReplaySession(progressed);

    expect(replay.caseView.clues.map((clue) => clue.id)).toEqual(["clue_burnt_relay", "clue_otdr_spike"]);
    expect(replay.ledger.unlockedClueIds).toEqual(["clue_burnt_relay", "clue_otdr_spike"]);
    expect(replay.ledger.turn).toBe(0);
    expect(replay.ledger.verifiedContradictionIds).toEqual([]);
  });
});
