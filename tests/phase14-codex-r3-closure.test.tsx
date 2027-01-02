import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { getFlagshipCase } from "../src/cases";
import { EvidenceLedger } from "../src/components/EvidenceLedger";
import { VerdictPlaybill } from "../src/components/VerdictPlaybill";
import { formatJudgeSessionMarkdown } from "../src/lib/case-export";
import { createInitialLedger, projectPublicCase } from "../src/lib/schema";
import {
  clearSession,
  commitSessionUpdate,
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

describe("Phase 14 — Codex Round-3 closure (R3-01..R3-05, R3-08, R3-09, R3-11, R3-12)", () => {
  it("R3-01 enforces strict expectedRevision CAS and terminal verdict immutability (solved cannot be overwritten by partial or Turn 1)", async () => {
    const storage = createMemoryStorage();
    const deck4 = getFlagshipCase("last-signal-deck-4");
    const publicView = projectPublicCase(deck4, deck4.clues.map((c) => c.id));
    const base = createStoredSession(publicView);
    const created = saveSessionWithResult(base, storage, { mode: "create" });
    expect(created).toEqual({ ok: true, revision: 1 });

    // Two writers both read revision=1:
    // Writer B seals a solved verdict based on rev 1 -> succeeds as rev 2.
    const solvedVerdict = gradeAccusation(
      deck4,
      { ...base.ledger, unlockedClueIds: deck4.clues.map((c) => c.id) },
      {
        suspectId: deck4.hiddenTruth.culpritId,
        clueIds: deck4.hiddenTruth.keyContradictions.map((c) => c.clueId),
        motive: deck4.hiddenTruth.realMotive,
      },
    );
    const solvedWrite = await commitSessionUpdate(
      {
        ...base,
        ledger: { ...base.ledger, unlockedClueIds: deck4.clues.map((c) => c.id), verdict: solvedVerdict },
      },
      { mode: "update", expectedRevision: 1 },
      storage,
    );
    expect(solvedWrite).toEqual({ ok: true, revision: 2 });

    // Writer A (also based on rev 1) tries to commit Turn 1 without verdict -> REJECTED as conflict with authoritative rev 2!
    const actConflict = await commitSessionUpdate(
      { ...base, ledger: { ...base.ledger, turn: 1 } },
      { mode: "update", expectedRevision: 1 },
      storage,
    );
    expect(actConflict.ok).toBe(false);
    if (!actConflict.ok) {
      expect(actConflict.reason).toBe("conflict");
      expect(actConflict.current?.revision).toBe(2);
      expect(actConflict.current?.ledger.verdict?.outcome).toBe("solved");
    }

    // Even if Writer C passes expectedRevision=2 with a DIFFERENT verdict (partial), terminal verdict immutability REJECTS it!
    const partialVerdict = gradeAccusation(deck4, base.ledger, {
      suspectId: deck4.hiddenTruth.culpritId,
      clueIds: [],
      motive: "Partial guess",
    });
    const verdictReplace = await commitSessionUpdate(
      { ...base, ledger: { ...base.ledger, verdict: partialVerdict } },
      { mode: "update", expectedRevision: 2 },
      storage,
    );
    expect(verdictReplace.ok).toBe(false);
    if (!verdictReplace.ok) {
      expect(verdictReplace.reason).toBe("stale");
    }
    expect(loadSession(base.sessionId, storage)?.ledger.verdict?.outcome).toBe("solved");

    // R3-01 clock-skew guard: reconcileStoredSession never lets revision 1 with a newer updatedAt override revision 3!
    const rev3 = { ...base, revision: 3, updatedAt: 1000 };
    const staleRev1NewClock = { ...base, revision: 1, updatedAt: 999999 };
    expect(reconcileStoredSession(rev3, staleRev1NewClock)).toBeNull();
  });

  it("R3-05 refuses to resurrect a deleted session on mode=update", () => {
    const storage = createMemoryStorage();
    const deck4 = getFlagshipCase("last-signal-deck-4");
    const base = createStoredSession(projectPublicCase(deck4));
    expect(saveSessionWithResult(base, storage, { mode: "create" })).toEqual({ ok: true, revision: 1 });
    expect(clearSession(base.sessionId, storage)).toBe(true);

    const updateDeleted = saveSessionWithResult(
      { ...base, ledger: { ...base.ledger, turn: 1 } },
      storage,
      { mode: "update", expectedRevision: 1 },
    );
    expect(updateDeleted).toEqual({ ok: false, reason: "deleted" });
    expect(loadSession(base.sessionId, storage)).toBeNull();
  });

  it("R3-02 disables Replay this case inside VerdictPlaybill while saveWarning is active", () => {
    const deck4 = getFlagshipCase("last-signal-deck-4");
    const publicView = projectPublicCase(deck4);
    const ledger = createInitialLedger(deck4, "r3_02_test");
    const verdict = gradeAccusation(deck4, ledger, {
      suspectId: deck4.hiddenTruth.culpritId,
      clueIds: [],
      motive: "Quota test",
    });

    const html = renderToStaticMarkup(
      <VerdictPlaybill
        verdict={verdict}
        caseView={publicView}
        ledger={{ ...ledger, verdict }}
        turnCount={1}
        saveWarning="Progress could not be saved."
        onRetrySave={vi.fn()}
        onReplay={vi.fn()}
        onHome={vi.fn()}
      />,
    );
    expect(html).toContain("Save your sealed verdict above before starting a replay");
    expect(html).toMatch(/disabled=""[^>]*>Replay this case<\/button>/);
  });

  it("R3-11 preserves explicit newlines in Markdown body continuations and SVG wrapped titles without breaking structure", () => {
    const deck4 = getFlagshipCase("last-signal-deck-4");
    const publicView = {
      ...projectPublicCase(deck4),
      title: "Été\n第二行",
    };
    const ledger = createInitialLedger(deck4, "r3_11_test");
    const multilineLedger = {
      ...ledger,
      turn: 1,
      history: [
        ...ledger.history,
        {
          turn: 1,
          playerAction: "Ask about\n# line two",
          beat: {
            ...publicView.openingScene,
            dialogue: "First line\nSecond line\n# Not a heading",
          },
        },
      ],
    };
    const md = formatJudgeSessionMarkdown(publicView, multilineLedger, []);
    expect(md).toContain("First line  \n  Second line  \n  \\# Not a heading");
    expect(md).not.toContain("\n# Not a heading");

    const verdict = gradeAccusation(deck4, ledger, {
      suspectId: deck4.hiddenTruth.culpritId,
      clueIds: [],
      motive: "Test",
    });
    const svg = renderVerdictPlaybillSvg(publicView, verdict, 1);
    expect(svg).toContain(">Été</text>");
    expect(svg).toContain(">第二行</text>");
  });

  it("R3-12 renders proper ARIA tabpanel, aria-controls, aria-labelledby, and only mounts active panel in EvidenceLedger", () => {
    const deck4 = getFlagshipCase("last-signal-deck-4");
    const publicView = projectPublicCase(deck4);
    const ledger = {
      ...createInitialLedger(deck4, "r3_12_test"),
      statements: [
        {
          turn: 1,
          suspectId: publicView.suspects[0]!.id,
          speakerName: publicView.suspects[0]!.name,
          quote: "Hidden statement button should not be mounted while Clues tab is active.",
        },
      ],
    };
    const html = renderToStaticMarkup(
      <EvidenceLedger
        caseView={publicView}
        ledger={ledger}
        onSelectClue={vi.fn()}
        onChallengeStatement={vi.fn()}
      />,
    );
    expect(html).toContain('role="tabpanel"');
    expect(html).toContain("aria-controls=");
    expect(html).toContain("aria-labelledby=");
    // Inactive statements tabpanel carries hidden attribute (skipped by useModalFocus R3-04 filter)
    expect(html).toMatch(/role="tabpanel"[^>]*hidden=""/);
  });
});
