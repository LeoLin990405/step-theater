import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { checkVerifyFreshness } from "../scripts/check-verify-freshness";
import { getFlagshipCase } from "../src/cases";
import { DirectorInspectorDrawer } from "../src/components/DirectorInspectorDrawer";
import { TheaterMarquee } from "../src/components/TheaterMarquee";
import { VerdictPlaybill } from "../src/components/VerdictPlaybill";
import { buildClimaxTimeline, formatJudgeSessionMarkdown } from "../src/lib/case-export";
import { buildPublicCaseTimeline } from "../src/lib/case-timeline";
import { forgeCaseWithTimeoutHedge } from "../src/lib/forge-runner";
import { runMockForge } from "../src/lib/mock-director";
import { createInitialLedger, projectPublicCase } from "../src/lib/schema";
import { callStep5Structured } from "../src/lib/stepfun-client";
import {
  clearSession,
  createStoredSession,
  getCaseCareerStamps,
  loadSession,
  saveSession,
  saveSessionWithResult,
  type SessionStorage,
} from "../src/lib/storage";
import {
  createForgedCaseBlueprintSchema,
  validateBlueprintIntegrity,
} from "../src/lib/validate-blueprint";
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
    expect(saveSessionWithResult(staleTurn6WithoutVerdict, storage)).toMatchObject({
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
    expect(saveSessionWithResult(staleTurn3Unsolved, storage)).toMatchObject({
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
    expect(saveSessionWithResult(staleSolveTurn2, storage)).toMatchObject({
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

describe("Phase 10 — Task 45 usage carry, timeline overlaps, hard puzzle kind, climax accuracy, safe Markdown & career CTA", () => {
  it("#27 carries Attempt 1 parsed usage across a repair timeout into Attempt 2's total usage", async () => {
    let callCount = 0;
    const mockFetch: typeof fetch = async () => {
      callCount += 1;
      if (callCount === 1) {
        // Attempt 1 initial call returns invalid JSON schema with usage (23 tokens), triggering 1-shot repair.
        return new Response(
          JSON.stringify({
            choices: [{ message: { content: JSON.stringify({ wrong: true }) } }],
            usage: { prompt_tokens: 15, completion_tokens: 8, total_tokens: 23 },
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }
      if (callCount === 2) {
        // Attempt 1 repair call times out.
        const err = new Error("Aborted by timeout");
        err.name = "TimeoutError";
        throw err;
      }
      // Attempt 2 hedge succeeds with 23 more tokens.
      return new Response(
        JSON.stringify({
          choices: [{ message: { content: JSON.stringify({ ok: "yes" }) } }],
          usage: { prompt_tokens: 15, completion_tokens: 8, total_tokens: 23 },
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    };

    const result = await forgeCaseWithTimeoutHedge({
      schema: z.object({ ok: z.literal("yes") }),
      jsonSchemaName: "test_schema",
      jsonSchema: { type: "object" },
      messages: [{ role: "user", content: "test" }],
      temperature: 0,
      firstAttemptTimeoutMs: 5_000,
      hedgeTimeoutMs: 5_000,
      totalBudgetMs: 15_000,
      callStep5: (opts) =>
        callStep5Structured({
          ...opts,
          fetchImpl: mockFetch,
          config: {
            allowMock: false,
            apiKey: "test-key",
            baseUrl: "https://example.invalid",
            model: "step-5",
            reasoningEffort: "low",
            secret: "test-secret",
            mode: "live",
          },
        }),
    });

    expect(result.attempts).toBe(2);
    expect(result.retriedAfterTimeout).toBe(true);
    expect(result.usage.totalTokens).toBe(46);
    expect(result.usage.promptTokens).toBe(30);
    expect(result.usage.completionTokens).toBe(16);
  });

  it("N01/N02/N07 detects cross-midnight and partial-interval overlaps and deduplicates identical ranges", () => {
    const deck4 = getFlagshipCase("last-signal-deck-4");
    const publicView = projectPublicCase(deck4);
    const ledger = createInitialLedger(deck4, "session_timeline_edge");
    const testView = {
      ...publicView,
      suspects: [
        {
          ...publicView.suspects[0]!,
          id: "suspect_midnight",
          name: "Midnight Guard",
          publicAlibi: "Patrolled Deck 4 from 23:50–00:15 without leaving.",
        },
        {
          ...publicView.suspects[1]!,
          id: "suspect_morning",
          name: "Morning Clerk",
          publicAlibi: "Cataloged manifests 09:50–10:15 and logged 09:50–10:15 twice.",
        },
        publicView.suspects[2]!,
      ],
      clues: [
        {
          ...publicView.clues[0]!,
          id: "clue_after_midnight",
          title: "Dock Badge Ping 00:05",
          summary: "Badge scanned at the stern hatch at 00:05.",
          startsUnlocked: true,
        },
        {
          ...publicView.clues[1]!,
          id: "clue_morning_window",
          title: "Cargo Lift Log",
          summary: "Freight elevator locked out 09:45–10:05.",
          startsUnlocked: true,
        },
      ],
    };
    const testLedger = {
      ...ledger,
      unlockedClueIds: ["clue_after_midnight", "clue_morning_window"],
    };

    const events = buildPublicCaseTimeline(testView, testLedger);
    const afterMidnightClue = events.find((e) => e.clueId === "clue_after_midnight");
    const morningClue = events.find((e) => e.clueId === "clue_morning_window");
    const morningAlibis = events.filter(
      (e) => e.kind === "alibi" && e.suspectId === "suspect_morning",
    );

    expect(afterMidnightClue?.overlapsSuspectIds).toContain("suspect_midnight");
    expect(morningClue?.overlapsSuspectIds).toContain("suspect_morning");
    expect(morningAlibis).toHaveLength(1);
  });

  it("N03 rejects mismatched puzzle.kind in ForgedCaseBlueprintSchema and validateBlueprintIntegrity", () => {
    const forgedCodeLock = runMockForge("A theft in an alpine cable car.", {
      preferredPuzzleKind: "code_lock",
    });
    const strictSwitchSchema = createForgedCaseBlueprintSchema({
      preferredPuzzleKind: "switch_board",
    });

    expect(strictSwitchSchema.safeParse(forgedCodeLock).success).toBe(false);
    expect(() =>
      validateBlueprintIntegrity(forgedCodeLock, { preferredPuzzleKind: "switch_board" }),
    ).toThrow(/puzzle\.kind/);
    expect(
      createForgedCaseBlueprintSchema({ preferredPuzzleKind: "code_lock" }).safeParse(forgedCodeLock)
        .success,
    ).toBe(true);
  });

  it("N04/N05/N11/N12 records true puzzleSolvedTurn, preserves dual clue+contradiction turns, falls back on empty turnLog, and escapes Markdown", () => {
    const deck4 = getFlagshipCase("last-signal-deck-4");
    const ledger = createInitialLedger(deck4, "session_climax_edge");
    const publicView = projectPublicCase(deck4, deck4.clues.map((c) => c.id));
    const rewardClue = deck4.clues.find((c) => c.id === deck4.puzzle.unlocksClueId)!;
    const contradiction = deck4.hiddenTruth.keyContradictions[0]!;

    const progressedLedger = {
      ...ledger,
      turn: 5,
      puzzleSolved: true,
      puzzleSolvedTurn: 2,
      unlockedClueIds: deck4.clues.map((c) => c.id),
      history: [
        ...ledger.history,
        {
          turn: 3,
          playerAction: "Confront *with* [evidence]\n## Fake Heading",
          beat: {
            ...publicView.openingScene,
            dialogue: "I never touched `relay` *or* #logs\nNew line here.",
            unlockedClueIds: [rewardClue.id],
            contradictionVerified: {
              contradictionId: contradiction.id,
              suspectId: contradiction.suspectId,
              clueId: contradiction.clueId,
              explanation: "Caught red-handed.",
            },
          },
        },
      ],
      verdict: gradeAccusation(
        deck4,
        { ...ledger, turn: 5, puzzleSolved: true, unlockedClueIds: deck4.clues.map((c) => c.id) },
        {
          suspectId: deck4.hiddenTruth.culpritId,
          clueIds: deck4.hiddenTruth.keyContradictions.map((c) => c.clueId),
          motive: deck4.hiddenTruth.realMotive,
        },
      ),
    };

    const milestones = buildClimaxTimeline(publicView, progressedLedger);
    const puzzleMilestone = milestones.find((m) => m.kind === "puzzle");
    expect(puzzleMilestone?.turn).toBe(2);
    expect(milestones.some((m) => m.kind === "clue" && m.turn === 3)).toBe(true);
    expect(milestones.some((m) => m.kind === "contradiction" && m.turn === 3)).toBe(true);
    // Chronological order: opening (0) -> puzzle (2) -> clue (3) -> contradiction (3) -> verdict (5)
    expect(milestones.map((m) => m.kind)).toEqual([
      "opening",
      "puzzle",
      "clue",
      "contradiction",
      "verdict",
    ]);

    // Legacy solved session without puzzleSolvedTurn renders null turn -> "Turn —"
    const legacyMilestones = buildClimaxTimeline(publicView, {
      ...progressedLedger,
      puzzleSolvedTurn: undefined,
    });
    expect(legacyMilestones.find((m) => m.kind === "puzzle")?.turn).toBeNull();

    // N11: empty turnLog[] falls back to telemetry synthesis in both Markdown & Inspector
    const sampleTelemetry = [
      {
        turn: 1,
        engine: "mock" as const,
        model: "mock-director",
        repaired: false,
        latencyMs: 42,
        violations: [],
        usage: {
          promptTokens: 100,
          completionTokens: 20,
          totalTokens: 120,
          cachedTokens: 50,
          reasoningTokens: 0,
        },
      },
    ];
    const md = formatJudgeSessionMarkdown(publicView, progressedLedger, sampleTelemetry, []);
    expect(md).toContain("## Turn-by-Turn Telemetry");
    expect(md).toContain("| 01 | 42 ms |");
    // N12: newlines & heading injection escaped inside playscript
    expect(md).not.toContain("\n## Fake Heading");
    expect(md).toContain("\\*with\\*");
    expect(md).toContain("\\#\\# Fake Heading");

    const inspectorHtml = renderToStaticMarkup(
      <DirectorInspectorDrawer
        open
        telemetry={sampleTelemetry}
        turnLog={[]}
        currentBeat={publicView.openingScene}
        verdict={undefined}
        caseView={publicView}
        ledger={ledger}
        onClose={vi.fn()}
      />,
    );
    expect(inspectorHtml).toContain('data-turn-log-entry="1"');
  });

  it("N08 shows Resume Stage (Turn 02) on TheaterMarquee when a case has both a solved badge and an active in-progress run", () => {
    const storage = createMemoryStorage();
    const deck4 = getFlagshipCase("last-signal-deck-4");
    const publicView = projectPublicCase(deck4);

    const solvedSession = createStoredSession(publicView);
    solvedSession.ledger.turn = 6;
    solvedSession.ledger.unlockedClueIds = deck4.clues.map((c) => c.id);
    solvedSession.ledger.verdict = gradeAccusation(deck4, solvedSession.ledger, {
      suspectId: deck4.hiddenTruth.culpritId,
      clueIds: deck4.hiddenTruth.keyContradictions.map((c) => c.clueId),
      motive: deck4.hiddenTruth.realMotive,
    });
    expect(saveSession(solvedSession, storage)).toBe(true);

    const activeSession = createStoredSession(publicView);
    activeSession.ledger.turn = 2;
    expect(saveSession(activeSession, storage)).toBe(true);

    const stamps = getCaseCareerStamps(storage);
    expect(stamps[deck4.id]?.status).toBe("solved");
    expect(stamps[deck4.id]?.resumableTurn).toBe(2);

    const html = renderToStaticMarkup(
      <TheaterMarquee
        cases={[
          {
            id: deck4.id,
            title: deck4.title,
            subtitle: deck4.subtitle,
            setting: deck4.setting,
            theme: deck4.theme,
            maxTurns: deck4.maxTurns,
            suspectCount: deck4.suspects.length,
            clueCount: deck4.clues.length,
            estimatedMinutes: 8,
          },
        ]}
        loading={false}
        careerStamps={stamps}
        onEnterCase={vi.fn()}
      />,
    );
    expect(html).toContain("Solved · 100/100");
    expect(html).toContain("Resume Stage (Turn 02)");
  });

  it("#26 rejects a swapped verification_report.json even when vf-sources.sha256 is untouched", () => {
    const tempRoot = mkdtempSync(join(tmpdir(), "step-theater-attest-"));
    try {
      cpSync(join(process.cwd(), "verify"), join(tempRoot, "verify"), { recursive: true });
      cpSync(join(process.cwd(), "src"), join(tempRoot, "src"), { recursive: true });
      cpSync(join(process.cwd(), "scripts"), join(tempRoot, "scripts"), { recursive: true });
      expect(checkVerifyFreshness(tempRoot)).toEqual({ ok: true, errors: [] });

      // Tamper only with verification_report.json (keep verdict: "pass" and same check count, tweak timestamp)
      const reportPath = join(tempRoot, "verify", "verification_report.json");
      const tampered = JSON.parse(readFileSync(reportPath, "utf8")) as Record<string, unknown>;
      tampered.timestamp = "2020-01-01T00:00:00.000Z";
      writeFileSync(reportPath, JSON.stringify(tampered, null, 2), "utf8");

      const result = checkVerifyFreshness(tempRoot);
      expect(result.ok).toBe(false);
      expect(result.errors.some((err) => err.includes("vf-attestation.json"))).toBe(true);
    } finally {
      rmSync(tempRoot, { recursive: true, force: true });
    }
  });
});
