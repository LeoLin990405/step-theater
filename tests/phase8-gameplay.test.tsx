import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { FLAGSHIP_CASES, getFlagshipCase, listFlagshipSummaries } from "../src/cases";
import { TheaterMarquee } from "../src/components/TheaterMarquee";
import { DirectorTurnRequestSchema } from "../src/lib/api-schemas";
import { buildPublicCaseTimeline } from "../src/lib/case-timeline";
import { runMockTurn } from "../src/lib/mock-director";
import { createInitialLedger, projectPublicCase } from "../src/lib/schema";
import { buildTurnMessages } from "../src/lib/stepfun-prompts";
import {
  createStoredSession,
  getCaseCareerStamps,
  listSavedSessions,
  saveSession,
  type SessionStorage,
} from "../src/lib/storage";
import { gradeAccusation } from "../src/lib/verdict";

function makeMemoryStorage(): SessionStorage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    key: (index) => Array.from(map.keys())[index] ?? null,
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
  };
}

describe("Phase 8 — Interrogation stance, chronological timeline & career stamps", () => {
  it("validates interrogation stance, keeps Message 0 byte-immutable, and differentiates mock pressure", () => {
    const blueprint = getFlagshipCase("last-signal-deck-4");
    const ledger = createInitialLedger(blueprint, "session_stance");

    expect(
      DirectorTurnRequestSchema.safeParse({
        caseId: blueprint.id,
        ledger,
        action: "Ask Voss about the lift",
        stance: "press",
      }).success,
    ).toBe(true);
    expect(
      DirectorTurnRequestSchema.safeParse({
        caseId: blueprint.id,
        ledger,
        action: "Ask Voss about the lift",
        stance: "hostile",
      }).success,
    ).toBe(false);

    const measuredMsgs = buildTurnMessages(blueprint, ledger, {
      action: "Ask Voss about the lift",
      stance: "measured",
    });
    const pressMsgs = buildTurnMessages(blueprint, ledger, {
      action: "Ask Voss about the lift",
      stance: "press",
    });
    const gentleMsgs = buildTurnMessages(blueprint, ledger, {
      action: "Ask Voss about the lift",
      stance: "empathetic",
    });

    // Message 0 stays 100% byte-identical across stances for KV prefix caching!
    expect(pressMsgs[0]?.content).toBe(measuredMsgs[0]?.content);
    expect(gentleMsgs[0]?.content).toBe(measuredMsgs[0]?.content);
    expect(pressMsgs[1]?.content).toContain('"stance":"press"');

    const pressBeat = runMockTurn(blueprint, ledger, {
      action: "Press Voss",
      targetSuspectId: "suspect_voss",
      stance: "press",
    });
    const measuredBeat = runMockTurn(blueprint, ledger, {
      action: "Ask Voss",
      targetSuspectId: "suspect_voss",
      stance: "measured",
    });
    const gentleBeat = runMockTurn(blueprint, ledger, {
      action: "Calm Voss",
      targetSuspectId: "suspect_voss",
      stance: "empathetic",
    });

    expect(pressBeat.composureDeltas[0]?.delta).toBeLessThan(measuredBeat.composureDeltas[0]!.delta);
    expect(gentleBeat.composureDeltas[0]?.delta).toBeGreaterThan(0);
  });

  it("extracts chronological public timeline events with alibi overlaps and zero secret leakage", () => {
    for (const blueprint of FLAGSHIP_CASES) {
      const ledger = createInitialLedger(blueprint, `session_timeline_${blueprint.id}`);
      const publicView = projectPublicCase(blueprint, ledger.unlockedClueIds);
      const events = buildPublicCaseTimeline(publicView, ledger);

      expect(events.length).toBeGreaterThan(0);
      for (let i = 1; i < events.length; i += 1) {
        expect(events[i]!.minuteOfDay).toBeGreaterThanOrEqual(events[i - 1]!.minuteOfDay);
      }

      const serialized = JSON.stringify(events);
      expect(serialized).not.toContain(blueprint.hiddenTruth.realMotive);
      expect(serialized).not.toContain(blueprint.hiddenTruth.methodSummary);
      expect(serialized).not.toContain(blueprint.puzzle.solution);
      for (const suspect of blueprint.suspects) {
        expect(serialized).not.toContain(suspect.secretTruth);
      }
    }

    // Deck 4: 02:11 Burnt Lift Relay Slip overlaps Henrik Voss's 01:30–03:00 engine room alibi!
    const deck4 = getFlagshipCase("last-signal-deck-4");
    const ledger = createInitialLedger(deck4, "session_deck4_overlap");
    const events = buildPublicCaseTimeline(projectPublicCase(deck4, ledger.unlockedClueIds), ledger);
    const relayEvent = events.find((event) => event.clueId === "clue_burnt_relay");
    expect(relayEvent?.timeLabel).toBe("02:11");
    expect(relayEvent?.overlapsSuspectIds).toContain("suspect_voss");
  });

  it("computes highest-priority career stamps and renders them on the marquee without dropping CTAs", () => {
    const storage = makeMemoryStorage();
    const deck4 = getFlagshipCase("last-signal-deck-4");
    const velvet = getFlagshipCase("velvet-auction");

    const solvedSession = createStoredSession(projectPublicCase(deck4));
    solvedSession.ledger.unlockedClueIds = deck4.clues.map((c) => c.id);
    solvedSession.ledger.verdict = gradeAccusation(deck4, solvedSession.ledger, {
      suspectId: deck4.hiddenTruth.culpritId,
      clueIds: deck4.hiddenTruth.keyContradictions.map((c) => c.clueId),
      motive: deck4.hiddenTruth.realMotive,
    });
    saveSession(solvedSession, storage);

    const activeSession = createStoredSession(projectPublicCase(velvet));
    activeSession.ledger.turn = 4;
    saveSession(activeSession, storage);

    expect(listSavedSessions(storage)).toHaveLength(2);
    const stamps = getCaseCareerStamps(storage);
    expect(stamps["last-signal-deck-4"]).toMatchObject({ status: "solved", score: 100 });
    expect(stamps["velvet-auction"]).toMatchObject({ status: "in_progress", turn: 4 });

    const markup = renderToStaticMarkup(
      <TheaterMarquee
        cases={listFlagshipSummaries()}
        loading={false}
        careerStamps={stamps}
        onEnterCase={vi.fn()}
      />,
    );
    expect(markup).toContain("Solved · 100/100");
    expect(markup).toContain("In progress · Turn 04/15");
    expect(markup).toContain("Resume Stage");
  });
});
