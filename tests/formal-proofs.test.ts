import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { getFlagshipCase, listFlagshipSummaries } from "../src/cases";
import { FORMAL_PROOF_SUMMARY } from "../src/lib/formal-proofs";
import { checkVerifyFreshness } from "../scripts/check-verify-freshness";

const reportPath = new URL("../verify/verification_report.json", import.meta.url);
const report = JSON.parse(readFileSync(reportPath, "utf8")) as {
  verdict: string;
  timestamp: string;
  checks: Array<{
    tool: string;
    target: string;
    passed: boolean;
    expected_fail: boolean;
    exit_code: number;
    stdout_tail: string;
  }>;
};

describe("formal proof summary", () => {
  it("loads a passing, failure-free verification report with a valid ISO-8601 timestamp", () => {
    expect(report.verdict).toBe("pass");
    expect(report.timestamp).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/);
    expect(Number.isNaN(Date.parse(report.timestamp))).toBe(false);
    expect(report.checks.length).toBeGreaterThanOrEqual(20);
    expect(report.checks.every((check) => check.passed)).toBe(true);
    expect(report.checks.filter((check) => !check.passed)).toHaveLength(0);
    expect(
      report.checks.some(
        (check) =>
          check.tool === "z3" &&
          check.target === "verify_verdict_z3_v1_witness.py" &&
          check.expected_fail &&
          check.passed,
      ),
    ).toBe(true);
    expect(
      report.checks.some(
        (check) =>
          check.tool === "quint:invVerdictIrreversible" &&
          check.target === "step_theater_v1.qnt" &&
          check.expected_fail &&
          check.passed,
      ),
    ).toBe(true);
    expect(checkVerifyFreshness()).toEqual({ ok: true, errors: [] });
  });

  it("stays synchronized with the checked-in machine report", () => {
    expect(FORMAL_PROOF_SUMMARY.report).toMatchObject({
      verdict: report.verdict,
      timestamp: report.timestamp,
      totalChecks: report.checks.length,
      failedChecks: report.checks.filter((check) => !check.passed).length,
    });
    expect(FORMAL_PROOF_SUMMARY.engineCount).toBe(6);
    expect(FORMAL_PROOF_SUMMARY.engines).toHaveLength(6);
    expect(FORMAL_PROOF_SUMMARY.engines.every((engine) => engine.status === "pass")).toBe(true);
  });

  it("exposes the exact six verdict tiers and quantitative evidence", () => {
    expect(FORMAL_PROOF_SUMMARY.engines.map((engine) => engine.verdict)).toEqual([
      "PROVED_UNSAT",
      "SYMBOLIC_PROVED",
      "PROVED_LEAN",
      "MODEL_CHECKED_EXHAUSTIVE",
      "FUZZED_ZERO_VIOLATIONS",
      "FUZZED_ZERO_VIOLATIONS",
    ]);
    expect(FORMAL_PROOF_SUMMARY.engines.find((engine) => engine.id === "lean4")?.qualifier).toBe(
      "0 sorry",
    );
    expect(FORMAL_PROOF_SUMMARY.tlcDistinctStates).toBeGreaterThan(1000000);
    const expectedWitnesses = report.checks.filter((check) => check.expected_fail).length;
    expect(expectedWitnesses).toBeGreaterThanOrEqual(12);
    expect(FORMAL_PROOF_SUMMARY.witnesses).toMatchObject({
      passed: expectedWitnesses,
      total: expectedWitnesses,
      label: `${expectedWitnesses}/${expectedWitnesses} [WITN]`,
    });
  });

  it("records the exact CEGIS counterexamples caught in verdict.ts", () => {
    expect(FORMAL_PROOF_SUMMARY.cegisCounterexamples).toHaveLength(2);
    expect(FORMAL_PROOF_SUMMARY.cegisCounterexamples[0]?.counterexample).toContain("80/100");
    expect(FORMAL_PROOF_SUMMARY.cegisCounterexamples[0]?.fix).toContain("culprit-owned contradictions");
    expect(FORMAL_PROOF_SUMMARY.cegisCounterexamples[1]?.counterexample).toContain("15 points");
    expect(FORMAL_PROOF_SUMMARY.cegisCounterexamples[1]?.fix).toContain("deduplicated");
  });

  it("states assumptions and unverified boundaries honestly", () => {
    expect(FORMAL_PROOF_SUMMARY.assumptions.length).toBeGreaterThanOrEqual(4);
    expect(FORMAL_PROOF_SUMMARY.unverifiedBoundaries.length).toBeGreaterThanOrEqual(5);
    const boundaries = FORMAL_PROOF_SUMMARY.unverifiedBoundaries.map((boundary) => boundary.title).join(" ");
    expect(boundaries).toContain("LLM narrative quality");
    expect(boundaries).toContain("Cryptographic primitives");
    expect(boundaries).toContain("Browser/runtime behavior");
    expect(boundaries).toContain("Concurrency and deployment");
  });

  it("keeps docs/SPEC.md, docs/DESIGN.md, docs/FORMAL_VERIFICATION.md, and README.md synchronized (#32, S02)", () => {
    const specText = readFileSync(new URL("../docs/SPEC.md", import.meta.url), "utf8");
    const designText = readFileSync(new URL("../docs/DESIGN.md", import.meta.url), "utf8");
    const formalDoc = readFileSync(new URL("../docs/FORMAL_VERIFICATION.md", import.meta.url), "utf8");
    const readme = readFileSync(new URL("../README.md", import.meta.url), "utf8");
    for (const summary of listFlagshipSummaries()) {
      expect(specText).toContain(summary.theme);
      expect(designText).toContain(summary.title);
    }
    const tlcFormatted = FORMAL_PROOF_SUMMARY.tlcDistinctStates.toLocaleString("en-US");
    expect(formalDoc).toContain(tlcFormatted);
    expect(formalDoc).toContain(FORMAL_PROOF_SUMMARY.witnesses.label);
    expect(readme).toContain(tlcFormatted);
    expect(readme).toContain(FORMAL_PROOF_SUMMARY.witnesses.label);
  });

  it("never exposes case secrets through the formal proof summary", () => {
    const blueprint = getFlagshipCase("last-signal-deck-4");
    const serialized = JSON.stringify(FORMAL_PROOF_SUMMARY);

    expect(serialized).not.toContain("hiddenTruth");
    expect(serialized).not.toContain(blueprint.hiddenTruth.culpritId);
    expect(serialized).not.toContain(blueprint.hiddenTruth.realMotive);
    expect(serialized).not.toContain(blueprint.hiddenTruth.methodSummary);
    expect(serialized).not.toContain(blueprint.puzzle.solution);
    for (const suspect of blueprint.suspects) {
      expect(serialized).not.toContain(suspect.secretTruth);
      expect(serialized).not.toContain(suspect.motive);
    }
  });
});
