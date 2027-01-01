import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { DirectorInspectorDrawer } from "../src/components/DirectorInspectorDrawer";
import { getFlagshipCase } from "../src/cases";
import { runMockAccusation } from "../src/lib/mock-director";
import { FORMAL_PROOF_SUMMARY } from "../src/lib/formal-proofs";
import {
  createInitialLedger,
  projectPublicCase,
  type StageBeat,
} from "../src/lib/schema";
import {
  DirectorTurnTelemetryEntrySchema,
  TokenUsageSchema,
  buildDirectorTurnLog,
  summarizeTelemetry,
  type DirectorTurnTelemetryEntry,
  type TurnTelemetry,
} from "../src/lib/director-telemetry";

const blueprint = getFlagshipCase("last-signal-deck-4");
const caseView = projectPublicCase(blueprint);
const ledger = createInitialLedger(blueprint, "session_inspector_test");

function legacyUsageForLog() {
  return { promptTokens: 200, completionTokens: 30, totalTokens: 230 };
}
const verdict = runMockAccusation(blueprint, ledger, {
  suspectId: "suspect_voss",
  clueIds: ["clue_burnt_relay"],
  motive: "Hide the audit.",
});

const telemetry: TurnTelemetry[] = [
  {
    turn: 1,
    engine: "step5",
    model: "step-5",
    repaired: true,
    latencyMs: 100,
    violations: ["speakerId: unknown suspect ghost"],
    usage: { promptTokens: 100, completionTokens: 20, totalTokens: 120 },
  },
  {
    turn: 2,
    engine: "step5",
    model: "step-5",
    repaired: false,
    latencyMs: 300,
    violations: [],
    usage: { promptTokens: 200, completionTokens: 30, totalTokens: 230 },
  },
  {
    turn: 3,
    engine: "step5",
    model: "step-5",
    repaired: false,
    latencyMs: 200,
    violations: [],
    usage: { promptTokens: 300, completionTokens: 30, totalTokens: 330 },
  },
];

describe("Task 13 Director Inspector", () => {
  it("renders nothing while closed", () => {
    expect(
      renderToStaticMarkup(
        <DirectorInspectorDrawer
          open={false}
          telemetry={telemetry}
          currentBeat={caseView.openingScene}
          verdict={undefined}
          onClose={() => undefined}
        />,
      ),
    ).toBe("");
  });

  it("renders cumulative telemetry metrics and the active live model", () => {
    const markup = renderToStaticMarkup(
      <DirectorInspectorDrawer
        open
        telemetry={telemetry}
        currentBeat={caseView.openingScene}
        verdict={undefined}
        onClose={() => undefined}
      />,
    );

    expect(markup).toContain('data-director-inspector="true"');
    expect(markup).toContain("Live · Step 5");
    expect(markup).toContain("step-5");
    expect(markup).toContain("P50 latency");
    expect(markup).toContain("200 ms");
    expect(markup).toContain("First-pass schema rate");
    expect(markup).toContain("66.7%");
    expect(markup).toContain("Continuity Guard violations");
    expect(markup).toContain("Prompt tokens");
    expect(markup).toContain("600");
    expect(markup).toContain("Completion tokens");
    expect(markup).toContain("80");
    expect(markup).toContain("Total tokens");
    expect(markup).toContain("680");
    expect(markup).toContain("KV Cache Hit Rate");
    expect(markup).toContain("0.0%");
    expect(markup).toContain("Reasoning Tokens");
    expect(markup).toContain("&quot;mood&quot;: &quot;storm&quot;");
  });

  it("builds validated per-turn log entries with cache hit rates and safe token defaults", () => {
    const log = buildDirectorTurnLog([
      {
        ...telemetry[0]!,
        usage: {
          promptTokens: 100,
          completionTokens: 20,
          totalTokens: 120,
          cachedTokens: 45,
          reasoningTokens: 7,
        },
      },
      {
        ...telemetry[1]!,
        usage: {
          promptTokens: 200,
          completionTokens: 30,
          totalTokens: 230,
          cachedTokens: 120,
          reasoningTokens: 9,
        },
      },
    ]);

    expect(log).toEqual([
      {
        turn: 1,
        latencyMs: 100,
        promptTokens: 100,
        cachedTokens: 45,
        cacheHitRate: 45,
        reasoningTokens: 7,
        repaired: true,
        violations: ["speakerId: unknown suspect ghost"],
      },
      {
        turn: 2,
        latencyMs: 300,
        promptTokens: 200,
        cachedTokens: 120,
        cacheHitRate: 60,
        reasoningTokens: 9,
        repaired: false,
        violations: [],
      },
    ]);
    expect(DirectorTurnTelemetryEntrySchema.safeParse(log[0]).success).toBe(true);
    expect(buildDirectorTurnLog([{ ...telemetry[1]!, usage: legacyUsageForLog() }])[0]).toMatchObject({
      cachedTokens: 0,
      reasoningTokens: 0,
      cacheHitRate: 0,
    });
  });

  it("renders a turn-by-turn telemetry timeline with guard violation details", () => {
    const turnLog: DirectorTurnTelemetryEntry[] = [
      {
        turn: 1,
        latencyMs: 100,
        promptTokens: 100,
        cachedTokens: 45,
        cacheHitRate: 45,
        reasoningTokens: 7,
        repaired: true,
        violations: ["speakerId: unknown suspect ghost"],
      },
      {
        turn: 2,
        latencyMs: 300,
        promptTokens: 200,
        cachedTokens: 120,
        cacheHitRate: 60,
        reasoningTokens: 9,
        repaired: false,
        violations: [],
      },
    ];
    const markup = renderToStaticMarkup(
      <DirectorInspectorDrawer
        open
        telemetry={telemetry}
        turnLog={turnLog}
        currentBeat={caseView.openingScene}
        verdict={undefined}
        onClose={() => undefined}
      />,
    );

    expect(markup).toContain("Turn-by-Turn Telemetry");
    expect(markup).toContain('data-turn-telemetry="true"');
    expect(markup).toContain('data-turn-log-entry="1"');
    expect(markup).toContain('data-turn-log-entry="2"');
    expect(markup).toContain("45.0%");
    expect(markup).toContain("60.0%");
    expect(markup).toContain("100 ms");
    expect(markup).toContain("300 ms");
    expect(markup).toContain("Guard violations");
    expect(markup).toContain("speakerId: unknown suspect ghost");
    expect(markup).toContain("Repaired");
    expect(markup).toContain("First pass");
  });

  it("falls back to an empty timeline when legacy sessions have no turn log", () => {
    const markup = renderToStaticMarkup(
      <DirectorInspectorDrawer
        open
        telemetry={[]}
        currentBeat={caseView.openingScene}
        verdict={undefined}
        onClose={() => undefined}
      />,
    );

    expect(markup).toContain("Turn-by-Turn Telemetry");
    expect(markup).toContain("No turns recorded yet.");
    expect(markup).not.toContain('data-turn-log-entry="');
  });

  it("defaults legacy token telemetry and renders cache and reasoning metrics", () => {
    const legacyUsage = TokenUsageSchema.parse({
      promptTokens: 200,
      completionTokens: 30,
      totalTokens: 230,
    });
    expect(summarizeTelemetry([{ ...telemetry[1]!, usage: legacyUsage }])).toMatchObject({
      cacheHitRate: 0,
      usage: { cachedTokens: 0, reasoningTokens: 0 },
    });

    const enriched: TurnTelemetry[] = [
      {
        ...telemetry[1]!,
        usage: {
          promptTokens: 200,
          completionTokens: 30,
          totalTokens: 230,
          cachedTokens: 90,
          reasoningTokens: 12,
        },
      },
    ];
    const markup = renderToStaticMarkup(
      <DirectorInspectorDrawer
        open
        telemetry={enriched}
        currentBeat={caseView.openingScene}
        verdict={undefined}
        onClose={() => undefined}
      />,
    );

    expect(markup).toContain("KV Cache Hit Rate");
    expect(markup).toContain("45.0%");
    expect(markup).toContain("Reasoning Tokens");
    expect(markup).toContain("12");
  });

  it("never renders hidden truth or a Director's Cut before a verdict exists", () => {
    const contaminatedBeat = {
      ...caseView.openingScene,
      hiddenTruth: blueprint.hiddenTruth,
      secretTruth: blueprint.suspects[0]!.secretTruth,
      motive: blueprint.suspects[0]!.motive,
      puzzle: { solution: blueprint.puzzle.solution },
    } as unknown as StageBeat;

    const markup = renderToStaticMarkup(
      <DirectorInspectorDrawer
        open
        telemetry={telemetry}
        currentBeat={contaminatedBeat}
        verdict={undefined}
        onClose={() => undefined}
      />,
    );

    expect(markup).not.toContain("Director&#x27;s Cut");
    expect(markup).not.toContain("Director's Cut");
    expect(markup).not.toContain("hiddenTruth");
    expect(markup).not.toContain("secretTruth");
    expect(markup).not.toContain("culpritId");
    expect(markup).not.toContain(blueprint.hiddenTruth.realMotive);
    expect(markup).not.toContain(blueprint.hiddenTruth.methodSummary);
    expect(markup).not.toContain(blueprint.puzzle.solution);
  });

  it("reveals the Director's Cut only after a verdict exists", () => {
    const markup = renderToStaticMarkup(
      <DirectorInspectorDrawer
        open
        telemetry={telemetry}
        currentBeat={caseView.openingScene}
        verdict={verdict}
        onClose={() => undefined}
      />,
    );

    expect(markup).toContain("Director&#x27;s Cut");
    expect(markup).toContain('data-director-cut="true"');
    expect(markup).toContain(verdict.hiddenTruth.culpritId);
    expect(markup).toContain(verdict.hiddenTruth.methodSummary);
  });

  it("shows all six formal proof engines and honest boundaries without leaking pre-verdict truth", () => {
    const markup = renderToStaticMarkup(
      <DirectorInspectorDrawer
        open
        telemetry={telemetry}
        currentBeat={caseView.openingScene}
        verdict={undefined}
        onClose={() => undefined}
      />,
    );

    expect(markup).toContain("Formal Proofs");
    expect(markup).toContain('data-formal-proofs="true"');
    expect(markup).toContain("6-engine verified");
    expect(markup).toContain(FORMAL_PROOF_SUMMARY.witnesses.label);
    for (const engine of FORMAL_PROOF_SUMMARY.engines) {
      expect(markup).toContain(engine.name);
      expect(markup).toContain(engine.verdict);
    }
    expect(markup).toContain("Assumptions");
    expect(markup).toContain("Unverified boundaries");
    expect(markup).toContain("LLM narrative quality");
    expect(markup).not.toContain("hiddenTruth");
    expect(markup).not.toContain(blueprint.hiddenTruth.realMotive);
  });

  it("keeps Formal Proofs available alongside the post-verdict Director's Cut", () => {
    const markup = renderToStaticMarkup(
      <DirectorInspectorDrawer
        open
        telemetry={telemetry}
        currentBeat={caseView.openingScene}
        verdict={verdict}
        onClose={() => undefined}
      />,
    );

    expect(markup).toContain("Formal Proofs");
    expect(markup).toContain("Director&#x27;s Cut");
    expect(markup).toContain('data-formal-proofs="true"');
    expect(markup).toContain('data-director-cut="true"');
  });

  it("labels mock telemetry as Offline Demo", () => {
    const markup = renderToStaticMarkup(
      <DirectorInspectorDrawer
        open
        telemetry={[{ ...telemetry[0]!, engine: "mock", model: "step-5" }]}
        currentBeat={caseView.openingScene}
        verdict={undefined}
        onClose={() => undefined}
      />,
    );

    expect(markup).toContain("Offline Demo");
    expect(markup).not.toContain("Live · Step 5");
  });
});
