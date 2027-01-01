import { mkdtemp, readFile, readdir, rmdir, unlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { FLAGSHIP_CASES } from "../src/cases";
import {
  buildScriptedTurns,
  calculateMetrics,
  parseBenchmarkArgs,
  renderMarkdownReport,
  runBenchmark,
  type TurnMetric,
} from "../scripts/bench-step5";

describe("15-turn Step 5 benchmark runner", () => {
  it("builds the specified 3/2/1/2/7 turn mix", () => {
    const turns = buildScriptedTurns();
    expect(turns).toHaveLength(15);
    expect(turns.filter((turn) => turn.kind === "explore")).toHaveLength(3);
    expect(turns.filter((turn) => turn.kind === "false_probe")).toHaveLength(2);
    expect(turns.filter((turn) => turn.kind === "puzzle")).toHaveLength(1);
    expect(turns.filter((turn) => turn.kind === "true_probe")).toHaveLength(2);
    expect(turns.filter((turn) => turn.kind === "followup")).toHaveLength(7);
  });

  it("uses public investigation-locked clue locations as Act-I exploration cues", () => {
    for (const blueprint of FLAGSHIP_CASES) {
      const investigationLocked = blueprint.clues.filter(
        (clue) => !clue.startsUnlocked && clue.id !== blueprint.puzzle.unlocksClueId,
      );
      const explore = buildScriptedTurns(blueprint).filter((turn) => turn.kind === "explore");

      expect(investigationLocked.length).toBeGreaterThan(0);
      expect(explore).toHaveLength(3);
      explore.forEach((turn, index) => {
        const clue = investigationLocked[index % investigationLocked.length]!;
        const suspect = blueprint.suspects[index]!;
        const action = turn.input.action;

        expect(action).toContain(suspect.name);
        expect(action).toContain(clue.location);
        expect(action).not.toContain(clue.id);
        expect(action).not.toContain(clue.summary);
        expect(action).not.toContain(blueprint.puzzle.solution);
        expect(action).not.toContain(blueprint.hiddenTruth.realMotive);
        expect(action).not.toContain(blueprint.hiddenTruth.methodSummary);
        for (const item of blueprint.suspects) {
          expect(action).not.toContain(item.secretTruth);
          expect(action).not.toContain(item.motive);
        }
      });
    }
  });

  it("keeps suspect-only exploration when no investigation-locked clues exist", () => {
    const base = FLAGSHIP_CASES[0]!;
    const blueprint = {
      ...base,
      clues: base.clues.map((clue) => ({
        ...clue,
        startsUnlocked: clue.id === base.puzzle.unlocksClueId ? false : true,
      })),
    };
    const explore = buildScriptedTurns(blueprint).filter((turn) => turn.kind === "explore");

    expect(explore).toHaveLength(3);
    for (const turn of explore) {
      expect(turn.input.action).not.toContain("inspect");
    }
  });

  it("parses case selection and Forge flags", () => {
    expect(parseBenchmarkArgs(["--mock", "--case", "all", "--include-forge"])).toEqual({
      mode: "mock",
      caseId: "all",
      includeForge: true,
    });
    expect(parseBenchmarkArgs([])).toEqual({
      mode: "live",
      caseId: "last-signal-deck-4",
      includeForge: false,
    });
    expect(() => parseBenchmarkArgs(["--case"])).toThrow(/requires a value/);
  });

  it("builds the same 15-turn probe mix for every flagship case", () => {
    for (const blueprint of FLAGSHIP_CASES) {
      const turns = buildScriptedTurns(blueprint);
      expect(turns).toHaveLength(15);
      expect(turns.filter((turn) => turn.kind === "explore")).toHaveLength(3);
      expect(turns.filter((turn) => turn.kind === "false_probe")).toHaveLength(2);
      expect(turns.filter((turn) => turn.kind === "puzzle")).toHaveLength(1);
      expect(turns.filter((turn) => turn.kind === "true_probe")).toHaveLength(2);
      expect(turns.filter((turn) => turn.kind === "followup")).toHaveLength(7);
      expect(turns.filter((turn) => turn.kind === "true_probe").map((turn) => turn.expectedContradictionId)).toEqual(
        blueprint.hiddenTruth.keyContradictions.map((contradiction) => contradiction.id),
      );
    }
  });

  it("calculates validity, contradiction, latency, and token metrics", () => {
    const turns: TurnMetric[] = Array.from({ length: 15 }, (_, index) => ({
      turn: index + 1,
      kind: "explore",
      repaired: index === 0,
      latencyMs: (index + 1) * 10,
      promptTokens: 10,
      completionTokens: 5,
      cachedTokens: 8,
      reasoningTokens: 2,
      violations: index === 0 ? ["speakerId"] : [],
      actualContradictionId: undefined,
      expectedContradictionId: undefined,
    }));
    turns[3] = { ...turns[3]!, kind: "false_probe", actualContradictionId: "false" };
    turns[4] = { ...turns[4]!, kind: "false_probe", actualContradictionId: undefined };
    turns[6] = {
      ...turns[6]!,
      kind: "true_probe",
      expectedContradictionId: "c1",
      actualContradictionId: "c1",
    };
    turns[7] = {
      ...turns[7]!,
      kind: "true_probe",
      expectedContradictionId: "c2",
      actualContradictionId: undefined,
    };

    const metrics = calculateMetrics(turns, { outcome: "solved", score: 100 }, "mock", "step-5");
    expect(metrics.firstPassValidRate).toBeCloseTo((14 / 15) * 100, 4);
    expect(metrics.repairedTurns).toBe(1);
    expect(metrics.guardViolations).toBe(1);
    expect(metrics.truePositives).toBe(1);
    expect(metrics.falsePositives).toBe(1);
    expect(metrics.contradictionAccuracy).toBe(50);
    expect(metrics.p50LatencyMs).toBe(80);
    expect(metrics.p95LatencyMs).toBe(150);
    expect(metrics.totalTokens).toBe(225);
    expect(metrics.cachedTokens).toBe(120);
    expect(metrics.reasoningTokens).toBe(30);
    expect(metrics.cacheHitRate).toBe(80);
    const markdown = renderMarkdownReport(metrics, turns, { outcome: "solved", score: 100 });
    expect(markdown).toContain("First-pass JSON/Zod valid rate");
    expect(markdown).toContain("KV cache hit rate");
    expect(markdown).toContain("Reasoning tokens");
  });

  it("runs all flagship cases plus Episode Forge in one mock benchmark", async () => {
    const reportDir = await mkdtemp(join(tmpdir(), "step-theater-bench-all-"));
    try {
      const result = await runBenchmark({
        mode: "mock",
        reportDir,
        caseId: "all",
        includeForge: true,
      });

      expect(result.cases).toHaveLength(3);
      expect(result.metrics.totalTurns).toBe(45);
      expect(result.metrics.truePositives).toBe(6);
      expect(result.metrics.falsePositives).toBe(0);
      expect(result.metrics.contradictionAccuracy).toBe(100);
      expect(result.metrics.verdictOutcome).toBe("solved");
      expect(result.forge).toMatchObject({ valid: true, mode: "mock", repaired: false });
      for (const caseResult of result.cases) {
        expect(caseResult.metrics.totalTurns).toBe(15);
        expect(caseResult.metrics.truePositives).toBe(2);
        expect(caseResult.metrics.falsePositives).toBe(0);
        expect(caseResult.verdict.outcome).toBe("solved");
      }

      const markdown = await readFile(result.markdownPath, "utf8");
      const json = JSON.parse(await readFile(result.jsonPath, "utf8")) as {
        metrics: { totalTurns: number };
        cases: unknown[];
        forge: { valid: boolean };
      };
      expect(markdown).toContain("multi-case continuity benchmark");
      expect(markdown).toContain("Episode Forge");
      for (const blueprint of FLAGSHIP_CASES) expect(markdown).toContain(blueprint.title);
      expect(json.metrics.totalTurns).toBe(45);
      expect(json.cases).toHaveLength(3);
      expect(json.forge.valid).toBe(true);
    } finally {
      for (const file of await readdir(reportDir)) {
        await unlink(join(reportDir, file));
      }
      await rmdir(reportDir);
    }
  });

  it("runs the full mock benchmark and writes JSON + Markdown reports", async () => {
    const reportDir = await mkdtemp(join(tmpdir(), "step-theater-bench-"));
    try {
      const result = await runBenchmark({ mode: "mock", reportDir });
      expect(result.metrics.totalTurns).toBe(15);
      expect(result.metrics.firstPassValidRate).toBe(100);
      expect(result.metrics.repairedTurns).toBe(0);
      expect(result.metrics.truePositives).toBe(2);
      expect(result.metrics.falsePositives).toBe(0);
      expect(result.metrics.contradictionAccuracy).toBe(100);
      expect(result.metrics.verdictOutcome).toBe("solved");
      expect(result.metrics.verdictScore).toBe(100);

      const markdown = await readFile(result.markdownPath, "utf8");
      const json = JSON.parse(await readFile(result.jsonPath, "utf8")) as { metrics: { totalTurns: number } };
      expect(markdown).toContain("Step 5 · 15-turn continuity benchmark");
      expect(markdown).toContain("Mock dry-run");
      expect(json.metrics.totalTurns).toBe(15);
    } finally {
      for (const file of await readdir(reportDir)) {
        await unlink(join(reportDir, file));
      }
      await rmdir(reportDir);
    }
  });
});
