import { mkdtemp, readFile, readdir, rmdir, unlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  buildScriptedTurns,
  calculateMetrics,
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

  it("calculates validity, contradiction, latency, and token metrics", () => {
    const turns: TurnMetric[] = Array.from({ length: 15 }, (_, index) => ({
      turn: index + 1,
      kind: "explore",
      repaired: index === 0,
      latencyMs: (index + 1) * 10,
      promptTokens: 10,
      completionTokens: 5,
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
    expect(renderMarkdownReport(metrics, turns, { outcome: "solved", score: 100 })).toContain(
      "First-pass JSON/Zod valid rate",
    );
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
