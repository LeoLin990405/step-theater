import { describe, expect, it } from "vitest";
import { getFlagshipCase } from "../src/cases";
import { redactLeakedSecrets } from "../src/lib/secret-leak-guard";

describe("deterministic secret-leak guard", () => {
  it("always redacts internal schema keys case-insensitively", () => {
    const blueprint = getFlagshipCase("last-signal-deck-4");
    const result = redactLeakedSecrets(
      "hiddenTruth secretTruth culpritId puzzle.solution HIDDENTRUTH Puzzle.Solution",
      blueprint,
      true,
    );

    expect(result.sanitized).toBe(
      "[REDACTED] [REDACTED] [REDACTED] [REDACTED] [REDACTED] [REDACTED]",
    );
    expect(result.leaked).toEqual(
      expect.arrayContaining(["hiddenTruth", "secretTruth", "culpritId", "puzzle.solution"]),
    );
  });

  it("redacts standalone and hyphen/en-dash separated puzzle solutions before solving", () => {
    const cases = [
      { caseId: "last-signal-deck-4", solution: "0214", separated: "0–2–1–4" },
      { caseId: "velvet-auction", solution: "101", separated: "1-0-1" },
      { caseId: "midnight-sleeper", solution: "0417", separated: "0-4-1-7" },
    ] as const;

    for (const entry of cases) {
      const blueprint = getFlagshipCase(entry.caseId);
      const result = redactLeakedSecrets(
        `The code is ${entry.solution}, or ${entry.separated}.`,
        blueprint,
        false,
      );

      expect(result.sanitized).toBe("The code is [REDACTED], or [REDACTED].");
      expect(result.sanitized).not.toContain(entry.solution);
      expect(result.sanitized).not.toContain(entry.separated);
      expect(result.leaked).toEqual(
        expect.arrayContaining(["puzzle.solution", "puzzle.solution-separated"]),
      );
    }
  });

  it("leaves normal dialogue and longer numeric tokens untouched", () => {
    const blueprint = getFlagshipCase("velvet-auction");
    const result = redactLeakedSecrets("The auction catalogue lists 1010 and room 210.", blueprint, false);

    expect(result).toEqual({ sanitized: "The auction catalogue lists 1010 and room 210.", leaked: [] });
  });

  it("allows the solved code in prose but still redacts schema keys", () => {
    const blueprint = getFlagshipCase("velvet-auction");
    const result = redactLeakedSecrets(
      "The switch sequence is 1-0-1; hiddenTruth stays server-only.",
      blueprint,
      true,
    );

    expect(result.sanitized).toBe("The switch sequence is 1-0-1; [REDACTED] stays server-only.");
    expect(result.leaked).toEqual(["hiddenTruth"]);
  });
});
