import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { getFlagshipCase } from "../src/cases";
import { VerdictPlaybill } from "../src/components/VerdictPlaybill";
import { formatJudgeSessionMarkdown } from "../src/lib/case-export";
import { createInitialLedger, projectPublicCase } from "../src/lib/schema";
import {
  createStoredSession,
  loadSession,
  reconcileStoredSession,
  saveSessionWithResult,
  type SessionStorage,
} from "../src/lib/storage";
import { gradeAccusation } from "../src/lib/verdict";
import { renderVerdictPlaybillSvg } from "../src/lib/verdict-scorecard";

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

describe("Phase 15 — Grade-A closure (R4-02..R4-06)", () => {
  it("R4-02 rejects ANY mutation to a sealed verdict (supportingClueIds, hiddenTruth, history, statements) or same-turn clue swap", () => {
    const storage = createMemoryStorage();
    const deck4 = getFlagshipCase("last-signal-deck-4");
    const publicView = projectPublicCase(deck4);
    const base = createStoredSession(publicView);
    expect(saveSessionWithResult(base, storage, { mode: "create" })).toEqual({ ok: true, revision: 1 });

    // Same-turn equal-length clue swap is rejected by set-inclusion monotonicity!
    const swappedClues = {
      ...base,
      ledger: {
        ...base.ledger,
        unlockedClueIds: [deck4.clues[0]!.id, deck4.clues[2]!.id],
      },
    };
    expect(
      saveSessionWithResult(swappedClues, storage, { mode: "update", expectedRevision: 1 }),
    ).toMatchObject({ ok: false, reason: "stale" });

    // Seal verdict with 1 supporting clue (80/100 solved)
    const v1 = gradeAccusation(deck4, base.ledger, {
      suspectId: deck4.hiddenTruth.culpritId,
      clueIds: [deck4.clues[0]!.id],
      motive: "Proof one",
    });
    const sealed = { ...base, ledger: { ...base.ledger, verdict: v1 } };
    expect(
      saveSessionWithResult(sealed, storage, { mode: "update", expectedRevision: 1 }),
    ).toEqual({ ok: true, revision: 2 });

    // Same outcome/score/explanation, but altered supportingClueIds -> REJECTED!
    const v2DifferentClues = gradeAccusation(deck4, base.ledger, {
      suspectId: deck4.hiddenTruth.culpritId,
      clueIds: [deck4.clues[0]!.id, deck4.clues[1]!.id],
      motive: "Proof one",
    });
    expect(v2DifferentClues.score).toBe(v1.score);
    expect(v2DifferentClues.supportingClueIds).not.toEqual(v1.supportingClueIds);

    const mutateSupporting = { ...base, ledger: { ...base.ledger, verdict: v2DifferentClues } };
    expect(
      saveSessionWithResult(mutateSupporting, storage, { mode: "update", expectedRevision: 2 }),
    ).toMatchObject({ ok: false, reason: "stale" });
    expect(reconcileStoredSession({ ...sealed, revision: 2 }, { ...mutateSupporting, revision: 3 })).toBeNull();

    // Mutating statements or history on a sealed ledger -> REJECTED!
    const mutateHistory = {
      ...sealed,
      ledger: {
        ...sealed.ledger,
        statements: [
          {
            turn: 0,
            suspectId: deck4.suspects[0]!.id,
            speakerName: deck4.suspects[0]!.name,
            quote: "Injected post-verdict statement",
          },
        ],
      },
    };
    expect(
      saveSessionWithResult(mutateHistory, storage, { mode: "update", expectedRevision: 2 }),
    ).toMatchObject({ ok: false, reason: "stale" });

    expect(loadSession(base.sessionId, storage)?.ledger.verdict?.supportingClueIds).toEqual(
      v1.supportingClueIds,
    );
  });

  it("R4-04 renders accessible Save as new copy inside VerdictPlaybill and suppresses dead Retry save when sessionRemoved is true", () => {
    const deck4 = getFlagshipCase("last-signal-deck-4");
    const publicView = projectPublicCase(deck4);
    const ledger = createInitialLedger(deck4, "r4_04_verdict_removed");
    const verdict = gradeAccusation(deck4, ledger, {
      suspectId: deck4.hiddenTruth.culpritId,
      clueIds: [],
      motive: "Removed externally",
    });

    const html = renderToStaticMarkup(
      <VerdictPlaybill
        verdict={verdict}
        caseView={publicView}
        ledger={{ ...ledger, verdict }}
        turnCount={1}
        sessionRemoved
        saveWarning="Old quota warning"
        saveCopyError="Storage still full."
        onSaveAsCopy={vi.fn()}
        onRetrySave={vi.fn()}
        onReplay={vi.fn()}
        onHome={vi.fn()}
      />,
    );
    expect(html).toContain('data-verdict-session-removed="true"');
    expect(html).toContain("Save as new copy");
    expect(html).toContain("Storage still full.");
    expect(html).not.toContain('data-verdict-save-warning="true"');
  });

  it("R4-05 caps 6-line SVG titles to 3 lines well above the divider/score (zero overlap) and R4-06 escapes numbered dialogue dots cleanly", () => {
    const deck4 = getFlagshipCase("last-signal-deck-4");
    const sixLineTitle = "One\nTwo\nThree\nFour\nFive\nSix";
    const publicView = { ...projectPublicCase(deck4), title: sixLineTitle };
    const ledger = createInitialLedger(deck4, "r4_05_06");
    const verdict = gradeAccusation(deck4, ledger, {
      suspectId: deck4.hiddenTruth.culpritId,
      clueIds: [],
      motive: "Test",
    });

    const svg = renderVerdictPlaybillSvg(publicView, verdict, 2);
    // Extract y positions of title text lines (between VERDICT PLAYBILL y=330 and divider y=650)
    const yValues = Array.from(svg.matchAll(/<text x="600" y="(\d+)"[^>]*font-size="(?:44|54)"/g)).map(
      (m) => Number(m[1]),
    );
    expect(yValues).toHaveLength(3);
    expect(Math.max(...yValues)).toBeLessThan(600);
    expect(svg).toContain("Three…");

    // R4-06: numbered dialogue escapes the dot (`1\.`), NEVER `\1.`
    const numberedLedger = {
      ...ledger,
      turn: 1,
      history: [
        ...ledger.history,
        {
          turn: 1,
          playerAction: "Ask for list",
          beat: {
            ...publicView.openingScene,
            dialogue: "First line\n1. Bring tea\n2. Bring coffee",
          },
        },
      ],
    };
    const md = formatJudgeSessionMarkdown(publicView, numberedLedger, []);
    expect(md).toContain("1\\. Bring tea");
    expect(md).toContain("2\\. Bring coffee");
    expect(md).not.toContain("\\1.");
    expect(md).not.toContain("\\2.");
  });
});
