import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { getFlagshipCase } from "../src/cases";
import { deriveEngineAvailability } from "../src/components/EngineBadge";
import { RedactedDocumentInspector } from "../src/components/InlinePuzzleCard";
import { buildStatementChallengePrompt, StageShell } from "../src/components/StageShell";
import { DirectorTurnRequestSchema } from "../src/lib/api-schemas";
import { projectPublicCase } from "../src/lib/schema";
import { isPuzzleAvailable } from "../src/lib/stagehand-hint";
import {
  createStoredSession,
  findResumableSession,
  loadSession,
  saveSession,
  sessionKey,
  type SessionStorage,
} from "../src/lib/storage";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

function makeMemoryStorage(): SessionStorage & { map: Map<string, string> } {
  const map = new Map<string, string>();
  return {
    map,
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

describe("Phase 7 resilience regressions (#06, #14–#19, #21, #23, #29)", () => {
  it("snapshots keys before removing corrupt sessions and catches storage exceptions (#21, #14)", () => {
    const blueprint = getFlagshipCase("last-signal-deck-4");
    const publicCase = projectPublicCase(blueprint);
    const valid = createStoredSession(publicCase);
    valid.ledger.turn = publicCase.maxTurns; // At maxTurns, still resumable for final accusation!

    const storage = makeMemoryStorage();
    storage.setItem(sessionKey("corrupt_first"), "{not valid json");
    saveSession(valid, storage);

    const found = findResumableSession(publicCase.id, storage);
    expect(found?.sessionId).toBe(valid.sessionId);
    expect(storage.map.has(sessionKey("corrupt_first"))).toBe(false);

    const throwingStorage: SessionStorage = {
      length: 1,
      key: () => sessionKey("boom"),
      getItem: () => {
        throw new Error("SecurityError");
      },
      setItem: () => {
        throw new Error("QuotaExceededError");
      },
      removeItem: () => {
        throw new Error("QuotaExceededError");
      },
    };
    expect(() => loadSession("boom", throwingStorage)).not.toThrow();
    expect(loadSession("boom", throwingStorage)).toBeNull();
    expect(() => findResumableSession(publicCase.id, throwingStorage)).not.toThrow();
    expect(saveSession(valid, throwingStorage)).toBe(false);
  });

  it("truncates long statement challenges cleanly within the 500-char API limit (#15)", () => {
    const blueprint = getFlagshipCase("last-signal-deck-4");
    const publicCase = projectPublicCase(blueprint);
    const session = createStoredSession(publicCase);

    for (const quote of ["q".repeat(439), "q".repeat(440), "q".repeat(480), "🔍".repeat(230)]) {
      const prompt = buildStatementChallengePrompt({
        turn: 12,
        suspectId: "suspect_voss",
        speakerName: "Henrik Voss",
        quote,
      });

      expect(prompt.length).toBeLessThanOrEqual(500);
      expect(
        DirectorTurnRequestSchema.safeParse({
          caseId: publicCase.id,
          ledger: session.ledger,
          action: prompt,
        }).success,
      ).toBe(true);
    }
  });

  it("unifies puzzle availability across hint and stage rendering (#19)", () => {
    const blueprint = getFlagshipCase("last-signal-deck-4");
    const publicCase = projectPublicCase(blueprint);
    const session = createStoredSession(publicCase);

    expect(isPuzzleAvailable(publicCase, session.ledger)).toBe(false);

    // Turn 2 with hint clue unlocked makes puzzle available even if latest beat has puzzleTriggered=false
    session.ledger.turn = 2;
    expect(isPuzzleAvailable(publicCase, session.ledger)).toBe(true);

    // Once solved, hidden
    session.ledger.puzzleSolved = true;
    expect(isPuzzleAvailable(publicCase, session.ledger)).toBe(false);
  });

  it("uses high-contrast light ink when UV lamp is enabled (#18)", () => {
    const sleeper = projectPublicCase(getFlagshipCase("midnight-sleeper"));
    const uvMarkup = renderToStaticMarkup(
      <RedactedDocumentInspector puzzle={sleeper.puzzle} uvOn onToggleUv={vi.fn()} />,
    );

    expect(uvMarkup).toContain('data-uv-active="true"');
    expect(uvMarkup).toContain("text-[#F2ECE0]");
    expect(uvMarkup).toContain("text-[#F5C563]");
    expect(uvMarkup).not.toContain('data-uv-stamp="manifest_carriage" class="inline-block -rotate-1 border border-amber-spot/70 bg-amber-spot/10 px-2 py-0.5 font-mono text-xs font-medium tracking-[0.12em] text-dossier-ink"');
  });

  it("distinguishes mock, live-ready, and live-unconfigured engine states (#23)", () => {
    expect(deriveEngineAvailability(null, false)).toBe("checking");
    expect(deriveEngineAvailability({ ok: true, mode: "mock", configured: false }, false)).toBe("mock");
    expect(deriveEngineAvailability({ ok: true, mode: "live", configured: true }, false)).toBe("live-ready");
    expect(deriveEngineAvailability({ ok: true, mode: "live", configured: false }, false)).toBe("unavailable");
    expect(deriveEngineAvailability(null, true)).toBe("unavailable");
  });

  it("disables Act at maxTurns while allowing final accusation and uses flex desktop viewport (#14, #29)", () => {
    const blueprint = getFlagshipCase("last-signal-deck-4");
    const publicCase = projectPublicCase(blueprint);
    const session = createStoredSession(publicCase);
    session.ledger.turn = publicCase.maxTurns;

    const markup = renderToStaticMarkup(<StageShell session={session} />);
    expect(markup).toContain("Turn limit reached — make your final accusation.");
    expect(markup).toContain("lg:flex lg:h-dvh lg:flex-col");
    expect(markup).not.toContain("lg:h-[calc(100dvh-74px)]");
  });
});
