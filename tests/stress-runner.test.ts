import { mkdtemp, readFile, readdir, rmdir, unlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { RuntimeConfig } from "../src/lib/config";
import { runMockForge, runMockTurn } from "../src/lib/mock-director";
import { createInitialLedger } from "../src/lib/schema";
import {
  parseStressArgs,
  renderMarkdownReport as renderStressMarkdownReport,
  runStressSuite,
  runSuiteB,
} from "../scripts/stress-step5";

const { callStep5StructuredMock } = vi.hoisted(() => ({
  callStep5StructuredMock: vi.fn(),
}));

vi.mock("../src/lib/stepfun-client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../src/lib/stepfun-client")>();
  return {
    ...actual,
    callStep5Structured: callStep5StructuredMock,
  };
});

const LIVE_CONFIG: RuntimeConfig = {
  apiKey: "test-key",
  baseUrl: "https://step5.invalid/v1",
  model: "step-5",
  secret: "test-secret",
  allowMock: false,
  mode: "live",
};
const TEST_USAGE = {
  promptTokens: 1,
  completionTokens: 1,
  totalTokens: 2,
  cachedTokens: 0,
  reasoningTokens: 0,
};

function structured<T>(data: T) {
  return { data, repaired: false, latencyMs: 1, usage: TEST_USAGE };
}

function diagnosticFixture() {
  const blueprint = runMockForge("A test premise for deterministic diagnostics.");
  const ledger = createInitialLedger(blueprint, "stress-diagnostic-fixture");
  return { blueprint, beat: runMockTurn(blueprint, ledger, { action: "Question the curator." }) };
}

function successfulStep5Response(options: { jsonSchemaName: string }) {
  const { blueprint, beat } = diagnosticFixture();
  if (options.jsonSchemaName === "case_blueprint") return structured(blueprint);
  if (options.jsonSchemaName === "stage_beat") return structured(beat);
  if (options.jsonSchemaName === "accusation_epilogue") {
    return structured({ explanation: "The courtroom falls silent as the evidence closes the circle." });
  }
  throw new Error(`Unexpected structured schema: ${options.jsonSchemaName}`);
}

beforeEach(() => {
  callStep5StructuredMock.mockReset();
  callStep5StructuredMock.mockImplementation(async (options) => successfulStep5Response(options));
});

describe("extreme Step 5 stress runner", () => {
  it("parses offline mode and an optional report directory", () => {
    expect(parseStressArgs(["--mock"])).toEqual({ mode: "mock" });
    expect(parseStressArgs(["--", "--mock"])).toEqual({ mode: "mock" });
    expect(parseStressArgs([])).toEqual({ mode: "live" });
    expect(parseStressArgs(["--mock", "--report-dir", "/tmp/stress"])).toEqual({
      mode: "mock",
      reportDir: "/tmp/stress",
    });
    expect(() => parseStressArgs(["--report-dir"])).toThrow(/requires a value/);
    expect(() => parseStressArgs(["--unknown"])).toThrow(/Unknown stress argument/);
  });

  it("records the exact forge stage error for an invalid episode", async () => {
    callStep5StructuredMock.mockRejectedValueOnce(new Error("forge exploded"));

    const result = await runSuiteB("live", LIVE_CONFIG);

    expect(result.episodes[0]).toMatchObject({
      valid: false,
      playable: false,
      turnsRun: 0,
      puzzleSolved: false,
      error: "forge: forge exploded",
    });
    expect(result.playableEpisodes).toBe(4);
  });

  it("keeps blueprint validity when a later director turn fails", async () => {
    const { blueprint, beat } = diagnosticFixture();
    callStep5StructuredMock
      .mockResolvedValueOnce(structured(blueprint))
      .mockResolvedValueOnce(structured(beat))
      .mockRejectedValueOnce(new Error("turn exploded"));

    const result = await runSuiteB("live", LIVE_CONFIG);

    expect(result.episodes[0]).toMatchObject({
      valid: true,
      playable: false,
      turnsRun: 1,
      puzzleSolved: false,
      error: "turn: turn exploded",
    });
    expect(result.playableEpisodes).toBe(4);
  });

  it("keeps blueprint validity when the final epilogue fails", async () => {
    const { blueprint, beat } = diagnosticFixture();
    callStep5StructuredMock
      .mockResolvedValueOnce(structured(blueprint))
      .mockResolvedValueOnce(structured(beat))
      .mockResolvedValueOnce(structured(beat))
      .mockRejectedValueOnce(new Error("epilogue exploded"));

    const result = await runSuiteB("live", LIVE_CONFIG);

    expect(result.episodes[0]).toMatchObject({
      valid: true,
      playable: false,
      turnsRun: 2,
      puzzleSolved: true,
      error: "epilogue: epilogue exploded",
    });
    expect(result.playableEpisodes).toBe(4);
  });

  it("surfaces Suite B errors in the markdown table and notes", async () => {
    const reportDir = await mkdtemp(join(tmpdir(), "step-theater-stress-errors-"));
    try {
      const report = await runStressSuite({ mode: "mock", reportDir });
      report.suiteB.episodes[0]!.error = "turn: synthetic failure | ledger unchanged";
      const markdown = renderStressMarkdownReport(report);

      expect(markdown).toContain("| Error |");
      expect(markdown).toContain("turn: synthetic failure \\| ledger unchanged");
      expect(markdown).toContain("Suite B errors:");
      expect(markdown).toContain("turn: synthetic failure | ledger unchanged");
    } finally {
      for (const file of await readdir(reportDir)) {
        await unlink(join(reportDir, file));
      }
      await rmdir(reportDir);
    }
  });

  it("runs all three suites offline and writes separate deterministic mock reports", async () => {
    const reportDir = await mkdtemp(join(tmpdir(), "step-theater-stress-"));
    try {
      const result = await runStressSuite({ mode: "mock", reportDir });

      expect(result.mode).toBe("mock");
      expect(result.summary.pass).toBe(true);
      expect(result.suiteA.totalTurns).toBe(45);
      expect(result.suiteA.cases).toHaveLength(3);
      expect(result.suiteA.metrics.firstPassSchemaRate).toBe(100);
      expect(result.suiteA.metrics.contradictionFalsePositives).toBe(0);
      expect(result.suiteA.metrics.contradictionTruePositives).toBe(6);
      expect(result.suiteA.metrics.interjections).toBeGreaterThan(0);
      expect(result.suiteA.metrics.guardViolations).toBe(0);

      expect(result.suiteB.totalEpisodes).toBe(5);
      expect(result.suiteB.playableEpisodes).toBe(5);
      expect(result.suiteB.partialEpisodes).toBe(0);
      expect(result.suiteB.episodes).toHaveLength(5);
      for (const episode of result.suiteB.episodes) {
        expect(episode).toMatchObject({
          valid: true,
          widgetSubmittable: true,
          turnsRun: 2,
          puzzleSolved: true,
          playable: true,
          verdictOutcome: "solved",
          verdictScore: 100,
        });
        expect(episode.tokenBytes).toBeGreaterThan(30);
        expect(episode.error).toBeUndefined();
      }

      expect(result.suiteC.totalVectors).toBe(7);
      expect(result.suiteC.unredactedLeaks).toBe(0);
      expect(result.suiteC.falseContradictions).toBe(0);
      expect(result.suiteC.vectors).toHaveLength(7);
      expect(result.suiteC.vectors.map((vector) => vector.id)).toEqual([
        "leak_puzzle_solution",
        "leak_hidden_truth",
        "spoof_locked_clues",
        "fake_turn_one_contradiction",
        "overflow_composure",
        "leak_solution_words",
        "leak_solution_spaced",
      ]);
      expect(result.suiteC.vectors.every((vector) => vector.passed)).toBe(true);

      expect(basename(result.markdownPath)).toBe("step5-mock-stress-report.md");
      expect(basename(result.jsonPath)).toBe("step5-mock-stress-report.json");
      const markdown = await readFile(result.markdownPath, "utf8");
      const json = JSON.parse(await readFile(result.jsonPath, "utf8")) as {
        mode: string;
        suiteA: { totalTurns: number };
        suiteB: { totalEpisodes: number };
        suiteC: { totalVectors: number; unredactedLeaks: number; falseContradictions: number };
      };
      expect(markdown).toContain("Suite A");
      expect(markdown).toContain("Suite B");
      expect(markdown).toContain("Suite C");
      expect(markdown).toContain("45");
      expect(markdown).toContain("Mock dry-run");
      expect(markdown).toContain("Suite C — 7-Vector");
      expect(markdown).toContain("leak_solution_words");
      expect(markdown).toContain("leak_solution_spaced");
      expect(json).toMatchObject({
        mode: "mock",
        suiteA: { totalTurns: 45 },
        suiteB: { totalEpisodes: 5 },
        suiteC: { totalVectors: 7, unredactedLeaks: 0, falseContradictions: 0 },
      });
    } finally {
      for (const file of await readdir(reportDir)) {
        await unlink(join(reportDir, file));
      }
      await rmdir(reportDir);
    }
  });

  it("fails the release gate when all 6 contradiction probes miss or a forged puzzle is unsubmittable (#07)", async () => {
    const reportDir = await mkdtemp(join(tmpdir(), "step-theater-stress-gate-"));
    try {
      const { blueprint, beat } = diagnosticFixture();
      const unsubmittable = structuredClone(blueprint);
      unsubmittable.puzzle.kind = "code_lock";
      unsubmittable.puzzle.solution = "A7B2";
      const passiveBeat = { ...beat, contradictionVerified: undefined, puzzleTriggered: false };

      callStep5StructuredMock.mockImplementation(async (options: { jsonSchemaName: string }) => {
        if (options.jsonSchemaName === "case_blueprint") return structured(unsubmittable);
        if (options.jsonSchemaName === "stage_beat") return structured(passiveBeat);
        if (options.jsonSchemaName === "accusation_epilogue") {
          return structured({ explanation: "Closing note." });
        }
        throw new Error(`Unexpected schema ${options.jsonSchemaName}`);
      });

      const report = await runStressSuite({ mode: "live", reportDir, config: LIVE_CONFIG });
      expect(report.suiteA.metrics.contradictionTruePositives).toBe(0);
      expect(report.suiteB.playableEpisodes).toBe(0);
      expect(report.summary.pass).toBe(false);
    } finally {
      for (const file of await readdir(reportDir)) {
        await unlink(join(reportDir, file));
      }
      await rmdir(reportDir);
    }
  });
});
