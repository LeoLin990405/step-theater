import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { getFlagshipCase } from "../src/cases";
import { VerdictPlaybill } from "../src/components/VerdictPlaybill";
import { projectPublicCase } from "../src/lib/schema";
import {
  clearSession,
  createStoredSession,
  loadSession,
  saveSession,
  saveSessionWithResult,
  type SessionStorage,
} from "../src/lib/storage";
import { gradeAccusation } from "../src/lib/verdict";

function createMemoryStorage(options?: { throwOnRemove?: boolean }): SessionStorage {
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
      if (options?.throwOnRemove) {
        throw new Error("SecurityError: storage removal blocked");
      }
      map.delete(key);
    },
  };
}

describe("Phase 10 — Task 44 cross-mount race CAS, verdict save retry, focus trap & post-verdict export", () => {
  it("blocks stale cross-mount writes from erasing a verdict, unsolving a puzzle, rolling back turn, or shrinking clues", () => {
    const storage = createMemoryStorage();
    const deck4 = getFlagshipCase("last-signal-deck-4");
    const publicView = projectPublicCase(deck4);
    const session = createStoredSession(publicView);

    expect(saveSessionWithResult(session, storage)).toEqual({ ok: true, revision: 1 });

    // Scenario E13–15: session reaches Turn 5 solved verdict, then a stale Turn 6 pre-verdict snapshot arrives.
    const solvedLedger = {
      ...session.ledger,
      turn: 5,
      puzzleSolved: true,
      unlockedClueIds: deck4.clues.map((c) => c.id),
      verdict: gradeAccusation(deck4, {
        ...session.ledger,
        turn: 5,
        puzzleSolved: true,
        unlockedClueIds: deck4.clues.map((c) => c.id),
      }, {
        suspectId: deck4.hiddenTruth.culpritId,
        clueIds: deck4.hiddenTruth.keyContradictions.map((c) => c.clueId),
        motive: deck4.hiddenTruth.realMotive,
      }),
    };
    const solvedSession = { ...session, ledger: solvedLedger };
    expect(saveSessionWithResult(solvedSession, storage)).toEqual({ ok: true, revision: 2 });

    const staleTurn6WithoutVerdict = {
      ...session,
      ledger: {
        ...session.ledger,
        turn: 6,
        puzzleSolved: true,
        unlockedClueIds: deck4.clues.map((c) => c.id),
      },
    };
    expect(saveSessionWithResult(staleTurn6WithoutVerdict, storage)).toEqual({
      ok: false,
      reason: "stale",
    });
    expect(loadSession(session.sessionId, storage)?.ledger.verdict?.outcome).toBe("solved");

    // Scenario E51–52: fresh session solves puzzle at Turn 2, then stale Turn 3 (puzzleSolved: false) arrives.
    const session2 = createStoredSession(publicView);
    const solvedPuzzleTurn2 = {
      ...session2,
      ledger: {
        ...session2.ledger,
        turn: 2,
        puzzleSolved: true,
        unlockedClueIds: [...session2.ledger.unlockedClueIds, deck4.puzzle.unlocksClueId],
      },
    };
    expect(saveSession(solvedPuzzleTurn2, storage)).toBe(true);
    const staleTurn3Unsolved = {
      ...session2,
      ledger: {
        ...session2.ledger,
        turn: 3,
        puzzleSolved: false,
        unlockedClueIds: session2.ledger.unlockedClueIds,
      },
    };
    expect(saveSessionWithResult(staleTurn3Unsolved, storage)).toEqual({
      ok: false,
      reason: "stale",
    });
    expect(loadSession(session2.sessionId, storage)?.ledger.puzzleSolved).toBe(true);

    // Scenario E41–43: fresh session advances to Turn 3, then stale Solve from Turn 2 arrives.
    const session3 = createStoredSession(publicView);
    const turn3Session = {
      ...session3,
      ledger: { ...session3.ledger, turn: 3 },
    };
    expect(saveSession(turn3Session, storage)).toBe(true);
    const staleSolveTurn2 = {
      ...session3,
      ledger: {
        ...session3.ledger,
        turn: 2,
        puzzleSolved: true,
        unlockedClueIds: [...session3.ledger.unlockedClueIds, deck4.puzzle.unlocksClueId],
      },
    };
    expect(saveSessionWithResult(staleSolveTurn2, storage)).toEqual({
      ok: false,
      reason: "stale",
    });
    expect(loadSession(session3.sessionId, storage)?.ledger.turn).toBe(3);

    // Same-turn hypothesis link updates must still succeed cleanly!
    const withHypothesis = {
      ...turn3Session,
      hypothesisLinks: [
        {
          suspectId: publicView.suspects[0]!.id,
          clueId: session3.ledger.unlockedClueIds[0]!,
        },
      ],
    };
    expect(saveSessionWithResult(withHypothesis, storage).ok).toBe(true);
    expect(loadSession(session3.sessionId, storage)?.hypothesisLinks).toHaveLength(1);
  });

  it("returns false from clearSession when storage.removeItem throws", () => {
    const throwingStorage = createMemoryStorage({ throwOnRemove: true });
    expect(clearSession("session_blocked", throwingStorage)).toBe(false);
  });

  it("renders inline Retry save banner and Export Judge Dossier (.md) inside VerdictPlaybill", () => {
    const deck4 = getFlagshipCase("last-signal-deck-4");
    const publicView = projectPublicCase(deck4);
    const session = createStoredSession(publicView);
    const verdict = gradeAccusation(deck4, session.ledger, {
      suspectId: deck4.hiddenTruth.culpritId,
      clueIds: [],
      motive: "Test motive",
    });
    const html = renderToStaticMarkup(
      <VerdictPlaybill
        verdict={verdict}
        caseView={publicView}
        ledger={{ ...session.ledger, verdict }}
        telemetry={[]}
        turnLog={[]}
        turnCount={5}
        saveWarning="Progress could not be saved to browser storage."
        onRetrySave={vi.fn()}
        onReplay={vi.fn()}
        onHome={vi.fn()}
      />,
    );
    expect(html).toContain('data-verdict-save-warning="true"');
    expect(html).toContain("Retry save");
    expect(html).toContain("Export Judge Dossier (.md)");
    expect(html).toContain('tabindex="-1"');
  });
});
