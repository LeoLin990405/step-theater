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

const DIGIT_WORDS = ["(?:zero|oh)", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"];
const SWITCH_WORDS = {
  0: "(?:off|down|open)",
  1: "(?:on|up|closed)",
} as const;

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

    if (/^\d{3,6}$/.test(solution)) {
      const digits = solution.split("");
      const delimited = new RegExp(
        `(?<![A-Za-z0-9_])${digits.join("[ .,/]+")}(?![A-Za-z0-9_])`,
        "g",
      );
      const delimitedResult = redactPattern(sanitized, delimited);
      if (delimitedResult.redacted) {
        sanitized = delimitedResult.text;
        leaked.push("puzzle.solution-delimited");
      }

      const spoken = new RegExp(
        `(?<![A-Za-z0-9_])${digits.map((digit) => DIGIT_WORDS[Number(digit)]).join("[ ,-]+")}(?![A-Za-z0-9_])`,
        "gi",
      );
      const spokenResult = redactPattern(sanitized, spoken);
      if (spokenResult.redacted) {
        sanitized = spokenResult.text;
        leaked.push("puzzle.solution-words");
      }
    }

    if (blueprint.puzzle.kind === "switch_board" && /^[01]{3,6}$/.test(solution)) {
      const switches = new RegExp(
        `(?<![A-Za-z0-9_])${solution.split("").map((digit) => SWITCH_WORDS[digit as "0" | "1"]).join("[-–/, ]+")}(?![A-Za-z0-9_])`,
        "gi",
      );
      const switchesResult = redactPattern(sanitized, switches);
      if (switchesResult.redacted) {
        sanitized = switchesResult.text;
        leaked.push("puzzle.solution-switches");
      }
    }

    if (solution.length >= 4 && /^[A-Za-z0-9]+$/.test(solution) && /[A-Za-z]/.test(solution)) {
      const caseInsensitive = new RegExp(
        `(?<![A-Za-z0-9_])${escapeRegExp(solution)}(?![A-Za-z0-9_])`,
        "gi",
      );
      const caseInsensitiveResult = redactPattern(sanitized, caseInsensitive);
      if (caseInsensitiveResult.redacted) {
        sanitized = caseInsensitiveResult.text;
        leaked.push("puzzle.solution-case-insensitive");
      }
    }
  }

  return { sanitized, leaked };
}
