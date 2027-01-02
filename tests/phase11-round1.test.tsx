import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { FLAGSHIP_CASES, getFlagshipCase } from "../src/cases";
import { AccusationModal } from "../src/components/AccusationModal";
import { TheaterMarquee } from "../src/components/TheaterMarquee";
import { computeCaseReadiness } from "../src/lib/case-readiness";
import { createInitialLedger, projectPublicCase } from "../src/lib/schema";
import {
  createStoredSession,
  getCaseCareerStamps,
  getDetectiveCareerSummary,
  reconcileStoredSession,
  saveSession,
  type SessionStorage,
} from "../src/lib/storage";
import { gradeAccusation } from "../src/lib/verdict";

function createMemoryStorage(): SessionStorage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null;
    },
    getItem(key: string) {
      return map.get(key) ?? null;
    },
    setItem(key: string, value: string) {
      map.set(key, value);
    },
    removeItem(key: string) {
      map.delete(key);
    },
  };
}

describe("Phase 11 (Round 1) — cross-tab session reconciliation, spoiler-free case readiness & career dossier", () => {
  it("reconciles newer cross-tab snapshots while strictly rejecting regressive snapshots", () => {
    const deck4 = getFlagshipCase("last-signal-deck-4");
    const publicView = projectPublicCase(deck4);
    const base = createStoredSession(publicView);
    const turn2 = {
      ...base,
      revision: 2,
      updatedAt: base.updatedAt + 1000,
      ledger: { ...base.ledger, turn: 2 },
    };
    const solved = {
      ...turn2,
      revision: 3,
      updatedAt: turn2.updatedAt + 1000,
      ledger: {
        ...turn2.ledger,
        puzzleSolved: true,
        verdict: gradeAccusation(deck4, turn2.ledger, {
          suspectId: deck4.hiddenTruth.culpritId,
          clueIds: [],
          motive: "Confession",
        }),
      },
    };

    // Advancing turn or sealing verdict reconciles cleanly
    expect(reconcileStoredSession(base, turn2)?.ledger.turn).toBe(2);
    expect(reconcileStoredSession(turn2, solved)?.ledger.verdict?.outcome).toBe("partial");

    // Regressing turn, puzzle, or verdict is strictly rejected
    expect(reconcileStoredSession(turn2, base)).toBeNull();
    expect(reconcileStoredSession(solved, turn2)).toBeNull();

    // Different sessionId is ignored
    const other = createStoredSession(publicView);
    expect(reconcileStoredSession(base, { ...other, revision: 99 })).toBeNull();
  });

  it("computes spoiler-free case readiness tiers across thin, building, and ready dossiers", () => {
    for (const blueprint of FLAGSHIP_CASES) {
      const ledger = createInitialLedger(blueprint, `readiness_${blueprint.id}`);
      const publicView = projectPublicCase(blueprint, ledger.unlockedClueIds);

      const initial = computeCaseReadiness(publicView, ledger, []);
      expect(initial.tier).toBe("thin");
      expect(initial.scorePercent).toBeGreaterThanOrEqual(0);
      expect(initial.scorePercent).toBeLessThanOrEqual(100);
      const serialized = JSON.stringify(initial);
      expect(serialized).not.toContain(blueprint.hiddenTruth.culpritId);
      expect(serialized).not.toContain(blueprint.hiddenTruth.realMotive);
      expect(serialized).not.toContain(blueprint.puzzle.solution);

      const building = computeCaseReadiness(
        publicView,
        { ...ledger, puzzleSolved: true },
        [],
      );
      expect(building.tier).toBe("building");

      const fullView = projectPublicCase(blueprint, blueprint.clues.map((c) => c.id));
      const ready = computeCaseReadiness(
        fullView,
        {
          ...ledger,
          unlockedClueIds: blueprint.clues.map((c) => c.id),
          puzzleSolved: true,
          verifiedContradictionIds: [blueprint.hiddenTruth.keyContradictions[0]!.id],
          statements: [
            {
              turn: 1,
              suspectId: blueprint.suspects[0]!.id,
              speakerName: blueprint.suspects[0]!.name,
              quote: "I never left the cabin.",
            },
          ],
        },
        [{ suspectId: blueprint.suspects[0]!.id, clueId: fullView.clues[0]!.id }],
      );
      expect(ready.tier).toBe("ready");
      expect(ready.label).toBe("Courtroom ready");
    }

    const deck4 = getFlagshipCase("last-signal-deck-4");
    const ledger = createInitialLedger(deck4, "modal_readiness");
    const publicView = projectPublicCase(deck4, ledger.unlockedClueIds);
    const html = renderToStaticMarkup(
      <AccusationModal
        open
        caseView={publicView}
        ledger={ledger}
        hypothesisLinks={[{ suspectId: publicView.suspects[0]!.id, clueId: publicView.clues[0]!.id }]}
        onClose={vi.fn()}
        onSubmit={vi.fn()}
      />,
    );
    expect(html).toContain('data-case-readiness="thin"');
    expect(html).toContain("Attach 1 board-pinned clue");
  });

  it("summarizes detective career stats and renders New Run beside Resume Stage", () => {
    const storage = createMemoryStorage();
    const deck4 = getFlagshipCase("last-signal-deck-4");
    const publicView = projectPublicCase(deck4, deck4.clues.map((c) => c.id));

    const solved = createStoredSession(publicView);
    solved.ledger.unlockedClueIds = deck4.clues.map((c) => c.id);
    solved.ledger.verdict = gradeAccusation(deck4, solved.ledger, {
      suspectId: deck4.hiddenTruth.culpritId,
      clueIds: deck4.hiddenTruth.keyContradictions.map((c) => c.clueId),
      motive: deck4.hiddenTruth.realMotive,
    });
    expect(saveSession(solved, storage)).toBe(true);

    const active = createStoredSession(projectPublicCase(deck4));
    active.ledger.turn = 3;
    expect(saveSession(active, storage)).toBe(true);

    const summary = getDetectiveCareerSummary(
      FLAGSHIP_CASES.map((c) => c.id),
      storage,
    );
    expect(summary).toMatchObject({
      totalFlagship: 3,
      solvedFlagship: 1,
      bestAverageScore: 100,
      activeRuns: 1,
      forgedCount: 0,
      totalSessions: 2,
    });

    const stamps = getCaseCareerStamps(storage);
    const marqueeHtml = renderToStaticMarkup(
      <TheaterMarquee
        cases={[
          {
            id: deck4.id,
            title: deck4.title,
            subtitle: deck4.subtitle,
            setting: deck4.setting,
            theme: deck4.theme,
            maxTurns: deck4.maxTurns,
            suspectCount: 3,
            clueCount: 6,
            estimatedMinutes: 5,
          },
        ]}
        loading={false}
        careerStamps={stamps}
        onEnterCase={vi.fn()}
      />,
    );
    expect(marqueeHtml).toContain("Resume Stage (Turn 03)");
    expect(marqueeHtml).toContain("New Run");
  });
});
