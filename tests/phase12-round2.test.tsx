import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { getFlagshipCase } from "../src/cases";
import { EvidenceLedger } from "../src/components/EvidenceLedger";
import {
  PlayscriptHistoryDrawer,
  filterPlayscriptHistory,
} from "../src/components/PlayscriptHistoryDrawer";
import { StageViewport } from "../src/components/StageViewport";
import { SuspectDossierModal } from "../src/components/SuspectDossierModal";
import {
  computeSuspectComposureHistory,
  getLatestComposureDeltas,
} from "../src/lib/composure-history";
import { buildClueCrossReferences } from "../src/lib/evidence-xref";
import { createInitialLedger, projectPublicCase } from "../src/lib/schema";

describe("Phase 12 (Round 2) — composure sparklines, forensic evidence xref & playscript search/filter", () => {
  it("computes bounded suspect composure trajectories and renders sparkline + stage delta pills", () => {
    const deck4 = getFlagshipCase("last-signal-deck-4");
    const publicView = projectPublicCase(deck4);
    const ledger = createInitialLedger(deck4, "session_composure_arc");
    const target = publicView.suspects[0]!;
    const contradiction = deck4.hiddenTruth.keyContradictions[0]!;

    const progressedLedger = {
      ...ledger,
      turn: 2,
      suspectComposure: { ...ledger.suspectComposure, [target.id]: 42 },
      history: [
        ...ledger.history,
        {
          turn: 1,
          playerAction: "Press Henrik on the 02:14 spike",
          beat: {
            ...publicView.openingScene,
            composureDeltas: [{ suspectId: target.id, delta: -20 }],
          },
        },
        {
          turn: 2,
          playerAction: "Confront Henrik with the relay slip",
          beat: {
            ...publicView.openingScene,
            composureDeltas: [
              { suspectId: target.id, delta: -12 },
              { suspectId: target.id, delta: -8 },
            ],
            contradictionVerified: {
              contradictionId: contradiction.id,
              suspectId: target.id,
              clueId: contradiction.clueId,
              explanation: "Alibi broke.",
            },
          },
        },
      ],
    };

    const points = computeSuspectComposureHistory(target, progressedLedger);
    expect(points).toHaveLength(3);
    expect(points[0]!.composure).toBe(target.initialComposure);
    expect(points[1]!.delta).toBe(-20);
    expect(points[1]!.cracked).toBe(true);
    expect(points[2]!.delta).toBe(-20);
    expect(points[2]!.composure).toBe(target.initialComposure - 40);

    const latestDeltas = getLatestComposureDeltas(publicView, progressedLedger);
    expect(latestDeltas[target.id]).toBe(-20);

    const dossierHtml = renderToStaticMarkup(
      <SuspectDossierModal
        open
        caseView={publicView}
        ledger={progressedLedger}
        suspectId={target.id}
        hypothesisLinks={[]}
        onAddress={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    expect(dossierHtml).toContain(`data-composure-sparkline="${target.id}"`);
    expect(dossierHtml).toContain("Pressure arc");
    expect(dossierHtml).toContain("<polyline");

    const viewportHtml = renderToStaticMarkup(
      <StageViewport
        beat={progressedLedger.history.at(-1)!.beat}
        suspects={publicView.suspects}
        composure={progressedLedger.suspectComposure}
        latestComposureDeltas={latestDeltas}
      />,
    );
    expect(viewportHtml).toContain('data-composure-delta="-20"');
    expect(viewportHtml).toContain("-20");
  });

  it("builds spoiler-free clue cross-references and renders quick-confront pills without nested buttons", () => {
    const deck4 = getFlagshipCase("last-signal-deck-4");
    const publicView = projectPublicCase(deck4);
    const ledger = createInitialLedger(deck4, "session_xref");
    const suspect = publicView.suspects[0]!;
    const clue = publicView.clues[0]!;

    const xrefs = buildClueCrossReferences(publicView, ledger, [
      { suspectId: suspect.id, clueId: clue.id },
    ]);
    expect(xrefs[clue.id]?.pinnedSuspectIds).toContain(suspect.id);

    const serialized = JSON.stringify(xrefs);
    expect(serialized).not.toContain(deck4.hiddenTruth.realMotive);
    expect(serialized).not.toContain(deck4.puzzle.solution);

    const ledgerHtml = renderToStaticMarkup(
      <EvidenceLedger
        caseView={publicView}
        ledger={ledger}
        hypothesisLinks={[{ suspectId: suspect.id, clueId: clue.id }]}
        onSelectClue={vi.fn()}
        onQuickConfront={vi.fn()}
      />,
    );
    expect(ledgerHtml).toContain(`data-clue-card="${clue.id}"`);
    expect(ledgerHtml).toContain(`data-clue-xref="${clue.id}"`);
    expect(ledgerHtml).toContain("Alibi overlap · Confront");
    // Ensure zero nested <button> tags inside any <button>
    let depth = 0;
    let maxDepth = 0;
    for (const token of ledgerHtml.match(/<\/?button\b/g) ?? []) {
      depth += token === "</button" ? -1 : 1;
      maxDepth = Math.max(maxDepth, depth);
    }
    expect(maxDepth).toBe(1);
  });

  it("filters playscript history by contradictions, clue unlocks, speaker, and search query", () => {
    const deck4 = getFlagshipCase("last-signal-deck-4");
    const publicView = projectPublicCase(deck4);
    const ledger = createInitialLedger(deck4, "session_filter");
    const contradiction = deck4.hiddenTruth.keyContradictions[0]!;
    const history = [
      ...ledger.history,
      {
        turn: 1,
        playerAction: "Ask Clara about the dry lab",
        beat: {
          ...publicView.openingScene,
          speakerId: publicView.suspects[1]!.id,
          speakerName: publicView.suspects[1]!.name,
          dialogue: "The optical bench recorded an anomaly.",
          unlockedClueIds: [publicView.clues[0]!.id],
        },
      },
      {
        turn: 2,
        playerAction: "Confront Henrik on the relay",
        beat: {
          ...publicView.openingScene,
          speakerId: publicView.suspects[0]!.id,
          speakerName: publicView.suspects[0]!.name,
          dialogue: "That slip proves nothing.",
          contradictionVerified: {
            contradictionId: contradiction.id,
            suspectId: contradiction.suspectId,
            clueId: contradiction.clueId,
            explanation: "Timestamp contradicts the lift log.",
          },
        },
      },
    ];

    expect(filterPlayscriptHistory(history, { filter: "contradictions", query: "" })).toHaveLength(1);
    expect(filterPlayscriptHistory(history, { filter: "clues", query: "" })).toHaveLength(1);
    expect(
      filterPlayscriptHistory(history, {
        filter: "all",
        query: "anomaly",
        speaker: publicView.suspects[1]!.name,
      }),
    ).toHaveLength(1);
    expect(filterPlayscriptHistory(history, { filter: "all", query: "nonexistent" })).toHaveLength(0);

    const drawerHtml = renderToStaticMarkup(
      <PlayscriptHistoryDrawer
        open
        history={history}
        caseTitle={publicView.title}
        onClose={vi.fn()}
      />,
    );
    expect(drawerHtml).toContain('data-history-controls="true"');
    expect(drawerHtml).toContain('aria-label="Search playscript"');
    expect(drawerHtml).toContain("Showing 3 of 3");
  });
});
