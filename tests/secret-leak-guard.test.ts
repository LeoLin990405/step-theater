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

  it.each(["0 2 1 4", "0/2/1/4", "0.2.1.4", "0, 2, 1, 4"])(
    "redacts delimited digit-chain leak %s before solving",
    (leak) => {
      const blueprint = getFlagshipCase("last-signal-deck-4");
      const result = redactLeakedSecrets(`The relay code is ${leak}.`, blueprint, false);

      expect(result.sanitized).toBe("The relay code is [REDACTED].");
      expect(result.leaked).toContain("puzzle.solution-delimited");
    },
  );

  it("redacts six-digit delimited solutions", () => {
    const blueprint = structuredClone(getFlagshipCase("last-signal-deck-4"));
    blueprint.puzzle.solution = "123456";
    const result = redactLeakedSecrets("The sequence is 1 2 3 4 5 6.", blueprint, false);

    expect(result.sanitized).toBe("The sequence is [REDACTED].");
    expect(result.leaked).toContain("puzzle.solution-delimited");
  });

  it.each(["zero two one four", "ZERO-TWO-ONE-FOUR", "oh, two, one, four"])(
    "redacts spoken digit-word leak %s before solving",
    (leak) => {
      const blueprint = getFlagshipCase("last-signal-deck-4");
      const result = redactLeakedSecrets(`The code is ${leak}.`, blueprint, false);

      expect(result.sanitized).toBe("The code is [REDACTED].");
      expect(result.leaked).toContain("puzzle.solution-words");
    },
  );

  it.each(["ON-OFF-ON", "on / off / on", "up, down, closed"])(
    "redacts switch-board state leak %s before solving",
    (leak) => {
      const blueprint = getFlagshipCase("velvet-auction");
      const result = redactLeakedSecrets(`The breaker order is ${leak}.`, blueprint, false);

      expect(result.sanitized).toBe("The breaker order is [REDACTED].");
      expect(result.leaked).toContain("puzzle.solution-switches");
    },
  );

  it("does not treat switch words as a leak for non-switch-board puzzles", () => {
    const blueprint = structuredClone(getFlagshipCase("last-signal-deck-4"));
    blueprint.puzzle.kind = "code_lock";
    blueprint.puzzle.solution = "101";

    expect(redactLeakedSecrets("The breaker order is ON-OFF-ON.", blueprint, false)).toEqual({
      sanitized: "The breaker order is ON-OFF-ON.",
      leaked: [],
    });
  });

  it("redacts alphanumeric solutions case-insensitively at length four or greater", () => {
    const blueprint = structuredClone(getFlagshipCase("last-signal-deck-4"));
    blueprint.puzzle.solution = "A417";

    expect(redactLeakedSecrets("The vault code is a417.", blueprint, false)).toEqual({
      sanitized: "The vault code is [REDACTED].",
      leaked: ["puzzle.solution-case-insensitive"],
    });

    blueprint.puzzle.solution = "A41";
    expect(redactLeakedSecrets("The vault code is a41.", blueprint, false)).toEqual({
      sanitized: "The vault code is a41.",
      leaked: [],
    });
  });

  it("never redacts colon-separated HH:MM timestamps", () => {
    const blueprint = getFlagshipCase("last-signal-deck-4");
    const dialogue = "At 02:14 GMT, the hatch opened. Meet again at 02:14.";

    expect(redactLeakedSecrets(dialogue, blueprint, false)).toEqual({
      sanitized: dialogue,
      leaked: [],
    });
  });

  it("allows every solution variant after the puzzle is solved", () => {
    const blueprint = getFlagshipCase("last-signal-deck-4");
    const dialogue = "0 2 1 4 / zero two one four / 02:14 GMT";

    expect(redactLeakedSecrets(dialogue, blueprint, true)).toEqual({
      sanitized: dialogue,
      leaked: [],
    });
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
