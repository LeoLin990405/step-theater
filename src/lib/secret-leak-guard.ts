import type { CaseBlueprint } from "./schema";

const SCHEMA_KEY_PATTERNS = [
  { kind: "hiddenTruth", pattern: /\bhiddenTruth\b/gi },
  { kind: "secretTruth", pattern: /\bsecretTruth\b/gi },
  { kind: "culpritId", pattern: /\bculpritId\b/gi },
  { kind: "puzzle.solution", pattern: /\bpuzzle\.solution\b/gi },
] as const;

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function redactPattern(text: string, pattern: RegExp): { text: string; redacted: boolean } {
  const redacted = text.replace(pattern, "[REDACTED]");
  return { text: redacted, redacted: redacted !== text };
}

export function redactLeakedSecrets(
  text: string,
  blueprint: CaseBlueprint,
  puzzleSolved: boolean,
): { sanitized: string; leaked: string[] } {
  let sanitized = text;
  const leaked: string[] = [];

  for (const { kind, pattern } of SCHEMA_KEY_PATTERNS) {
    const result = redactPattern(sanitized, pattern);
    if (result.redacted) {
      sanitized = result.text;
      leaked.push(kind);
    }
  }

  const solution = blueprint.puzzle.solution;
  if (!puzzleSolved && solution) {
    const standalone = new RegExp(
      `(?<![A-Za-z0-9_])${escapeRegExp(solution)}(?![A-Za-z0-9_])`,
      "g",
    );
    const standaloneResult = redactPattern(sanitized, standalone);
    if (standaloneResult.redacted) {
      sanitized = standaloneResult.text;
      leaked.push("puzzle.solution");
    }

    if (/^\d{3,4}$/.test(solution)) {
      const separated = new RegExp(
        `(?<![A-Za-z0-9_])${solution.split("").join("[-–]")}(?![A-Za-z0-9_])`,
        "g",
      );
      const separatedResult = redactPattern(sanitized, separated);
      if (separatedResult.redacted) {
        sanitized = separatedResult.text;
        leaked.push("puzzle.solution-separated");
      }
    }
  }

  return { sanitized, leaked };
}
