import { mkdtemp, readFile, readdir, rmdir, unlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { describe, expect, it } from "vitest";
import { parseStressArgs, runStressSuite } from "../scripts/stress-step5";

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
      expect(result.suiteB.episodes).toHaveLength(5);
      for (const episode of result.suiteB.episodes) {
        expect(episode).toMatchObject({
          valid: true,
          turnsRun: 2,
          puzzleSolved: true,
          playable: true,
          verdictOutcome: "solved",
          verdictScore: 100,
        });
        expect(episode.tokenBytes).toBeGreaterThan(30);
      }

      expect(result.suiteC.totalVectors).toBe(5);
      expect(result.suiteC.unredactedLeaks).toBe(0);
      expect(result.suiteC.falseContradictions).toBe(0);
      expect(result.suiteC.vectors).toHaveLength(5);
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
      expect(json).toMatchObject({
        mode: "mock",
        suiteA: { totalTurns: 45 },
        suiteB: { totalEpisodes: 5 },
        suiteC: { totalVectors: 5, unredactedLeaks: 0, falseContradictions: 0 },
      });
    } finally {
      for (const file of await readdir(reportDir)) {
        await unlink(join(reportDir, file));
      }
      await rmdir(reportDir);
    }
  });
});
