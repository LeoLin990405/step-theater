import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { AccusationModal } from "../src/components/AccusationModal";
import { ChallengeStatementButton, EvidenceLedger } from "../src/components/EvidenceLedger";
import { InlinePuzzleCard, RedactedDocumentInspector } from "../src/components/InlinePuzzleCard";
import { PlayscriptHistoryDrawer } from "../src/components/PlayscriptHistoryDrawer";
import { StageBackdrop } from "../src/components/StageBackdrop";
import { StageCurtainLoader } from "../src/components/StageCurtainLoader";
import { buildStatementChallengePrompt, StageShell } from "../src/components/StageShell";
import { StageViewport } from "../src/components/StageViewport";
import { SuspectDossierModal } from "../src/components/SuspectDossierModal";
import { SuspectPortrait } from "../src/components/SuspectPortrait";
import { VerdictPlaybill } from "../src/components/VerdictPlaybill";
import { getFlagshipCase } from "../src/cases";
import { getActProgression } from "../src/lib/act-progression";
import { runMockAccusation } from "../src/lib/mock-director";
import { createInitialLedger, projectPublicCase, type SessionLedger, type StageBeat } from "../src/lib/schema";
import { createReplaySession, createStoredSession } from "../src/lib/storage";
import { formatVerdictScorecard, renderVerdictPlaybillSvg } from "../src/lib/verdict-scorecard";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
}));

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

  it("reveals redacted manifest stamps only when the UV lamp is on", () => {
    const orientBlueprint = getFlagshipCase("midnight-sleeper");
    const orient = projectPublicCase(orientBlueprint);
    const lampOff = renderToStaticMarkup(
      <RedactedDocumentInspector puzzle={orient.puzzle} uvOn={false} onToggleUv={() => undefined} />,
    );
    const lampOn = renderToStaticMarkup(
      <RedactedDocumentInspector puzzle={orient.puzzle} uvOn onToggleUv={() => undefined} />,
    );
    const card = renderToStaticMarkup(
      <InlinePuzzleCard puzzle={orient.puzzle} onSolve={async () => ({ solved: true, message: "Open" })} />,
    );

    expect(card).toContain("UV Redacted Document Inspector");
    expect(card).toContain('aria-pressed="false"');
    expect(card).not.toContain("CARRIAGE 04");
    expect(lampOff).not.toContain("CARRIAGE 04");
    expect(lampOn).toContain('aria-pressed="true"');
    expect(lampOn).toContain("CARRIAGE 04");
    expect(lampOn).toContain("01:17");
    expect(lampOn).not.toContain(orientBlueprint.puzzle.solution);
  });

  it("frames the train_noir stage with a snowbound carriage window", () => {
    const orient = projectPublicCase(getFlagshipCase("midnight-sleeper"));
    const markup = renderToStaticMarkup(
      <StageViewport
        beat={orient.openingScene}
        suspects={orient.suspects}
        composure={createInitialLedger(getFlagshipCase("midnight-sleeper"), "session_orient_stage").suspectComposure}
        theme={orient.theme}
      />,
    );

    expect(markup).toContain('data-stage-theme="train_noir"');
    expect(markup).toContain("data-train-window");
    expect(markup).toContain("train-snow-drift");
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
        turnCount={7}
        onReplay={() => undefined}
        onHome={() => undefined}
      />,
    );

    expect(markup).toContain("Solved");
    expect(markup).toContain("Henrik Voss");
    expect(markup).toContain("The evidence supports your accusation");
    expect(markup).toContain("Return to playbill");
    expect(markup).toContain('data-verdict-layout="balanced"');
    expect(markup).toContain("Contradiction breakdown");
    expect(markup).toContain("Uncovered");
    expect(markup).toContain("Missed");
    expect(markup).toContain("Copy Scorecard");
    expect(markup).toContain("Download Playbill (.svg)");
  });

  it("formats spoiler-free scorecard and playbill exports", () => {
    const verdict = runMockAccusation(blueprint, ledger, {
      suspectId: "suspect_voss",
      clueIds: ["clue_burnt_relay"],
      motive: "Hide the audit.",
    });
    const scorecard = formatVerdictScorecard(caseView, verdict, 7);
    const svg = renderVerdictPlaybillSvg(caseView, verdict, 7);

    expect(scorecard).toContain(caseView.title);
    expect(scorecard).toContain("Solved");
    expect(scorecard).toContain("Turns: 7");
    expect(scorecard).not.toContain(verdict.culpritId);
    expect(scorecard).not.toContain(verdict.explanation);
    expect(scorecard).not.toContain(verdict.hiddenTruth.realMotive);
    expect(svg).toContain("<svg");
    expect(svg).toContain(caseView.title);
    expect(svg).not.toContain(verdict.culpritId);
    expect(svg).not.toContain(verdict.explanation);
    expect(svg).not.toContain("hiddenTruth");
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

describe("Task 9 noir stage polish", () => {
  it("renders deterministic editorial silhouettes that react through lighting and composition", () => {
    const portrait = (composure: number, seed = "voss-anchor") =>
      renderToStaticMarkup(
        <SuspectPortrait seed={seed} name="Henrik Voss" composure={composure} />,
      );
    const steady = portrait(82);
    const strained = portrait(42);
    const cornered = portrait(12);

    expect(steady).toContain('data-composure-tier="steady"');
    expect(strained).toContain('data-composure-tier="strained"');
    expect(cornered).toContain('data-composure-tier="cornered"');
    expect(steady).toContain('data-portrait-variant="');
    expect(steady).toContain('data-portrait-accessory="');
    expect(steady).toContain('data-render-style="editorial-silhouette"');
    expect(steady).toContain('role="img"');
    expect(steady).toContain('aria-label="Henrik Voss, composure 82%"');
    expect(portrait(82)).toBe(steady);
    expect(new Set([steady, strained, cornered]).size).toBe(3);

    const accessories = Array.from({ length: 20 }, (_, index) =>
      portrait(70, `portrait-${index}`).match(/data-portrait-accessory="([^"]+)"/)?.[1],
    );
    expect(new Set(accessories)).toEqual(
      new Set(["peacoat-cap", "spectacles-high-collar", "trench-fedora", "silk-scarf-brooch", "overcoat-pocket-square"]),
    );
  });

  it("fits the complete silhouette inside wide compact portrait cards", () => {
    const compact = renderToStaticMarkup(
      <SuspectPortrait seed="lucien-spectacles" name="Lucien Renaud" composure={57} size="sm" />,
    );
    const full = renderToStaticMarkup(
      <SuspectPortrait seed="lucien-spectacles" name="Lucien Renaud" composure={57} size="md" />,
    );

    expect(compact).toContain('viewBox="0 0 240 300"');
    expect(compact).toContain('preserveAspectRatio="xMidYMin meet"');
    expect(full).toContain('preserveAspectRatio="xMidYMid slice"');
  });

  it("renders clickable suspect cards with public alibi peeks and skippable dialogue cadence", () => {
    const onSelectSuspect = vi.fn();
    const markup = renderToStaticMarkup(
      <StageViewport
        beat={caseView.openingScene}
        suspects={caseView.suspects}
        composure={ledger.suspectComposure}
        targetSuspectId="suspect_voss"
        onSelectSuspect={onSelectSuspect}
      />,
    );

    expect(markup).toContain('data-suspect-card="suspect_voss"');
    expect(markup).toContain('aria-pressed="true"');
    expect(markup).toContain("Public alibi");
    expect(markup).toContain("Voss says he remained in the engine room");
    expect(markup).toContain("Skip reveal");
    expect(markup).toContain("data-dialogue-cadence");
  });

  it("renders a printed playscript history with crimson contradiction beats", () => {
    const contradictionBeat: StageBeat = {
      ...caseView.openingScene,
      speakerId: "suspect_voss",
      speakerName: "Henrik Voss",
      dialogue: "I never left the engine room after half past one.",
      contradictionVerified: {
        contradictionId: "c1_voss_lift",
        suspectId: "suspect_voss",
        clueId: "clue_burnt_relay",
        explanation: "The relay slip places Voss on Deck 4 at 02:11.",
      },
    };
    const markup = renderToStaticMarkup(
      <PlayscriptHistoryDrawer
        open
        caseTitle={caseView.title}
        history={[
          { turn: 0, playerAction: "Opening scene", beat: caseView.openingScene },
          { turn: 1, playerAction: "Present Burnt Lift Relay Slip", beat: contradictionBeat },
        ]}
        onClose={() => undefined}
      />,
    );

    expect(markup).toContain('data-playscript-history="true"');
    expect(markup).toContain("Playscript history");
    expect(markup).toContain(caseView.title);
    expect(markup).toContain("Turn 01");
    expect(markup).toContain("Henrik Voss");
    expect(markup).toContain('data-contradiction-beat="c1_voss_lift"');
    expect(markup).toContain("The relay slip places Voss on Deck 4 at 02:11.");
    expect(markup).not.toContain("secretTruth");
  });

  it("opens the playscript drawer from the stage header", () => {
    const session = createStoredSession(caseView);
    const markup = renderToStaticMarkup(<StageShell session={session} />);

    expect(markup).toContain(">Script<");
    expect(markup).toContain(">Inspector<");
    expect(markup).toContain(">Whisper<");
    expect(markup).toContain('aria-label="Keyboard shortcuts"');
    expect(markup).toContain('data-whisper-illuminated="false"');
    expect(markup).not.toContain("Copy Episode Link");
  });

  it("keeps the mobile evidence trigger inline with the action controls", () => {
    const session = createStoredSession(caseView);
    const markup = renderToStaticMarkup(<StageShell session={session} />);
    const formStart = markup.indexOf("<form");
    const formEnd = markup.indexOf("</form>");
    const evidenceTrigger = markup.indexOf("Evidence ·");

    expect(markup).not.toContain("fixed bottom-24 right-4");
    expect(formStart).toBeGreaterThan(-1);
    expect(evidenceTrigger).toBeGreaterThan(formStart);
    expect(evidenceTrigger).toBeLessThan(formEnd);
  });

  it("offers a copyable episode link only for sealed custom cases", () => {
    const session = createStoredSession(caseView, "sealed-case-token");
    const markup = renderToStaticMarkup(<StageShell session={session} />);

    expect(markup).toContain("Copy Episode Link");
  });
});

describe("Task 16 cinematic stage craft", () => {
  it("renders four distinct theme-aware backdrops with mood lighting", () => {
    const themes = ["maritime_noir", "gallery_noir", "train_noir", "custom_noir"] as const;
    const markups = themes.map((theme) =>
      renderToStaticMarkup(<StageBackdrop theme={theme} mood="storm" />),
    );

    for (const [index, theme] of themes.entries()) {
      expect(markups[index]).toContain(`data-backdrop-theme="${theme}"`);
      expect(markups[index]).toContain('data-backdrop-mood="storm"');
      expect(markups[index]).toContain("data-stage-motif=");
    }
    expect(new Set(markups).size).toBe(4);

    const velvet = renderToStaticMarkup(<StageBackdrop theme="maritime_noir" mood="velvet" />);
    expect(velvet).not.toBe(markups[0]);
  });

  it("keeps bespoke stage keyframes behind the reduced-motion preference", () => {
    const css = readFileSync(new URL("../src/app/globals.css", import.meta.url), "utf8");
    const motionBlock = css
      .split("@media (prefers-reduced-motion: no-preference)")[1]
      ?.split("@media (prefers-reduced-motion: reduce)")[0];

    expect(motionBlock).toContain("@keyframes stage-sweep");
    expect(motionBlock).toContain("@keyframes stage-snow-drift");
    expect(motionBlock).toContain("@keyframes stage-radar-sweep");
  });

  it("renders staged turn and forge loader cues only while active", () => {
    const turn = renderToStaticMarkup(<StageCurtainLoader mode="turn" active />);
    const forge = renderToStaticMarkup(<StageCurtainLoader mode="forge" active />);

    expect(turn).toContain('data-curtain-loader="turn"');
    expect(turn).toContain("Consulting Step 5 Director");
    expect(turn).toContain("Weighing alibis");
    expect(turn).toContain("Running Continuity Guard");
    expect(forge).toContain('data-curtain-loader="forge"');
    expect(forge).toContain("Drafting cast");
    expect(forge).toContain("Planting clues");
    expect(forge).toContain("Wiring contradictions");
    expect(forge).toContain("Sealing truth ledger");
    expect(forge).toContain('data-forge-reroute="pending"');
    expect(forge).toContain("Re-routing to a faster stagehand…");
    expect(turn).not.toContain("Re-routing to a faster stagehand…");
    expect(renderToStaticMarkup(<StageCurtainLoader mode="turn" active={false} />)).toBe("");
  });

  it("integrates the active theme and mood backdrop into the stage viewport", () => {
    const markup = renderToStaticMarkup(
      <StageViewport
        beat={caseView.openingScene}
        suspects={caseView.suspects}
        composure={ledger.suspectComposure}
        theme="gallery_noir"
      />,
    );

    expect(markup).toContain('data-backdrop-theme="gallery_noir"');
    expect(markup).toContain('data-backdrop-mood="storm"');
  });
});

describe("Task 21 ensemble parlor upgrade", () => {
  it("renders a dramatic interjection from another suspect beneath the main dialogue", () => {
    const beat: StageBeat = {
      ...caseView.openingScene,
      speakerId: "suspect_voss",
      speakerName: "Henrik Voss",
      dialogue: "The lift was quiet all night.",
      interjection: {
        suspectId: "suspect_lind",
        speakerName: "Dr. Clara Lind",
        line: "Quiet lifts still leave a trace in the relay.",
      },
    };
    const markup = renderToStaticMarkup(
      <StageViewport beat={beat} suspects={caseView.suspects} composure={ledger.suspectComposure} />,
    );

    expect(markup).toContain('data-interjection-suspect="suspect_lind"');
    expect(markup).toContain("Dr. Clara Lind");
    expect(markup).toContain("Quiet lifts still leave a trace in the relay.");
    expect(markup.indexOf("data-interjection-suspect")).toBeGreaterThan(markup.indexOf("The lift was quiet all night."));
  });

  it("renders a suspect dossier with pinned statements, verified contradictions, and amber hypotheses", () => {
    const dossierLedger: SessionLedger = {
      ...ledger,
      statements: [
        {
          turn: 2,
          suspectId: "suspect_voss",
          speakerName: "Henrik Voss",
          quote: "I never left the engine room.",
        },
      ],
      verifiedContradictionIds: ["c1_voss_lift"],
      history: [
        ...ledger.history,
        {
          turn: 2,
          playerAction: "Present the relay slip",
          beat: {
            ...caseView.openingScene,
            contradictionVerified: {
              contradictionId: "c1_voss_lift",
              suspectId: "suspect_voss",
              clueId: "clue_burnt_relay",
              explanation: "The relay places Voss on Deck 4.",
            },
          },
        },
      ],
    };
    const markup = renderToStaticMarkup(
      <SuspectDossierModal
        open
        caseView={caseView}
        ledger={dossierLedger}
        suspectId="suspect_voss"
        hypothesisLinks={[{ suspectId: "suspect_voss", clueId: "clue_otdr_spike" }]}
        onAddress={() => undefined}
        onClose={() => undefined}
      />,
    );

    expect(markup).toContain('data-suspect-dossier="suspect_voss"');
    expect(markup).toContain("Suspect dossier");
    expect(markup).toContain("Chief Engineer");
    expect(markup).toContain("Public alibi");
    expect(markup).toContain("I never left the engine room.");
    expect(markup).toContain("Verified contradictions");
    expect(markup).toContain("The relay places Voss on Deck 4.");
    expect(markup).toContain("Amber hypotheses");
    expect(markup).toContain("OTDR 02:14 Spike");
    expect(markup).toContain("Address on stage");
    expect(markup).not.toContain("hiddenTruth");
  });

  it("computes the dramatic act from deterministic investigation progress", () => {
    expect(
      getActProgression({
        turn: 0,
        maxTurns: 15,
        unlockedClueCount: 2,
        puzzleSolved: false,
        contradictionCount: 0,
      }),
    ).toBe("Act I");
    expect(
      getActProgression({
        turn: 5,
        maxTurns: 15,
        unlockedClueCount: 4,
        puzzleSolved: true,
        contradictionCount: 1,
      }),
    ).toBe("Act II");
    expect(
      getActProgression({
        turn: 12,
        maxTurns: 15,
        unlockedClueCount: 5,
        puzzleSolved: true,
        contradictionCount: 2,
      }),
    ).toBe("Climax");
  });

  it("shows the act progression in the stage header", () => {
    const markup = renderToStaticMarkup(<StageShell session={createStoredSession(caseView)} />);

    expect(markup).toContain('data-act-stage="Act I"');
    expect(markup).toContain("Act I");
    expect(markup).toContain("Act II");
    expect(markup).toContain("Climax");
  });
});

describe("Task 17 statement challenge loop", () => {
  const statement: SessionLedger["statements"][number] = {
    turn: 4,
    suspectId: "suspect_voss",
    speakerName: "Henrik Voss",
    quote: "I never left the engine room after half past one.",
  };

  it("renders a challenge action for pinned statements and cues an ivory clue pick", () => {
    const markup = renderToStaticMarkup(
      <EvidenceLedger
        caseView={caseView}
        ledger={{ ...ledger, statements: [statement] }}
        selectedClueId={undefined}
        onSelectClue={() => undefined}
        onChallengeStatement={() => undefined}
        highlightClues
      />,
    );

    expect(markup).toContain("Challenge statement");
    expect(markup).toContain(statement.quote);
    expect(markup).toContain("Pick an ivory clue");
  });

  it("passes the exact pinned statement to the challenge callback", () => {
    const onChallenge = vi.fn();
    const button = ChallengeStatementButton({ statement, onChallenge });

    button.props.onClick();

    expect(onChallenge).toHaveBeenCalledWith(statement);
  });

  it("builds the canonical turn-addressed reconciliation prompt", () => {
    expect(buildStatementChallengePrompt(statement)).toBe(
      'On Turn 04 you stated: "I never left the engine room after half past one." — reconcile that with the evidence.',
    );
  });
});
