import { z } from "zod";
import {
  CaseBlueprintSchema,
  isPuzzleSolutionSubmittable,
  type CaseBlueprint,
  type InlinePuzzle,
} from "./schema";

export type PreferredPuzzleKindOption = "auto" | InlinePuzzle["kind"];

export interface ForgeBlueprintValidationOptions {
  preferredPuzzleKind?: PreferredPuzzleKindOption;
}

export class BlueprintIntegrityError extends Error {
  readonly issues: string[];

  constructor(issues: string[]) {
    super(`Invalid case blueprint: ${issues.join("; ")}`);
    this.name = "BlueprintIntegrityError";
    this.issues = issues;
  }
}

export function collectForgedBlueprintIssues(
  blueprint: CaseBlueprint,
  options?: ForgeBlueprintValidationOptions,
): string[] {
  const issues: string[] = [];
  const suspectIds = new Set(blueprint.suspects.map((suspect) => suspect.id));
  const initialClueIds = new Set(
    blueprint.clues.filter((clue) => clue.startsUnlocked).map((clue) => clue.id),
  );

  if (initialClueIds.size < 2) {
    issues.push("clues: at least two clues must start unlocked");
  }
  if (blueprint.theme !== "custom_noir") {
    issues.push("theme: forged cases must use custom_noir");
  }
  if (blueprint.hiddenTruth.keyContradictions.length !== 2) {
    issues.push("hiddenTruth.keyContradictions: forged cases must define exactly 2 key contradictions");
  }
  if (
    options?.preferredPuzzleKind &&
    options.preferredPuzzleKind !== "auto" &&
    blueprint.puzzle.kind !== options.preferredPuzzleKind
  ) {
    issues.push(
      `puzzle.kind: expected "${options.preferredPuzzleKind}" but received "${blueprint.puzzle.kind}"`,
    );
  }
  if (!isPuzzleSolutionSubmittable(blueprint.puzzle)) {
    issues.push(`puzzle.solution: invalid format for ${blueprint.puzzle.kind}`);
  }
  if (!initialClueIds.has(blueprint.puzzle.hintClueId)) {
    issues.push("puzzle.hintClueId: hint clue must start unlocked");
  }
  if (blueprint.puzzle.hintClueId === blueprint.puzzle.unlocksClueId) {
    issues.push("puzzle.hintClueId: hint clue cannot equal unlocksClueId");
  }
  const redactedLines = blueprint.puzzle.redactedLines ?? [];
  if (blueprint.puzzle.kind === "redacted_doc") {
    if (redactedLines.length < 3 || redactedLines.length > 5) {
      issues.push("puzzle.redactedLines: redacted_doc puzzles must include 3 to 5 redacted lines");
    }
  } else if (redactedLines.length > 0) {
    issues.push(`puzzle.redactedLines: ${blueprint.puzzle.kind} puzzles must not include redacted lines`);
  }
  for (const clue of blueprint.clues) {
    if (clue.contradicts && !suspectIds.has(clue.contradicts.suspectId)) {
      issues.push(`clues.${clue.id}.contradicts: unknown suspect ${clue.contradicts.suspectId}`);
    }
  }
  for (const [index, choice] of blueprint.openingScene.choices.entries()) {
    if (choice.targetSuspectId && !suspectIds.has(choice.targetSuspectId)) {
      issues.push(`openingScene.choices.${index}: unknown suspect ${choice.targetSuspectId}`);
    }
    if (choice.suggestedClueId && !initialClueIds.has(choice.suggestedClueId)) {
      issues.push(
        `openingScene.choices.${index}: suggested clue ${choice.suggestedClueId} must start unlocked`,
      );
    }
  }
  return issues;
}

export function createForgedCaseBlueprintSchema(
  options?: ForgeBlueprintValidationOptions,
): z.ZodType<CaseBlueprint> {
  return z.preprocess(
    (input) =>
      typeof input === "object" && input !== null && !Array.isArray(input)
        ? { ...input, theme: "custom_noir" }
        : input,
    CaseBlueprintSchema.superRefine((blueprint, ctx) => {
      for (const issue of collectForgedBlueprintIssues(blueprint, options)) {
        ctx.addIssue({ code: "custom", message: issue });
      }
    }),
  );
}

export const ForgedCaseBlueprintSchema: z.ZodType<CaseBlueprint> = createForgedCaseBlueprintSchema();

export function validateBlueprintIntegrity(
  input: unknown,
  options?: ForgeBlueprintValidationOptions,
): CaseBlueprint {
  const normalizedInput =
    typeof input === "object" && input !== null && !Array.isArray(input)
      ? { ...input, theme: "custom_noir" }
      : input;
  const parsed = CaseBlueprintSchema.safeParse(normalizedInput);
  if (!parsed.success) {
    throw new BlueprintIntegrityError(
      parsed.error.issues.map((issue) => {
        const path = issue.path.length > 0 ? issue.path.join(".") : "blueprint";
        return `${path}: ${issue.message}`;
      }),
    );
  }

  const blueprint = parsed.data;
  const issues = collectForgedBlueprintIssues(blueprint, options);
  if (issues.length > 0) {
    throw new BlueprintIntegrityError(issues);
  }
  return blueprint;
}
