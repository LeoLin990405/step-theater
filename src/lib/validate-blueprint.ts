import { CaseBlueprintSchema, type CaseBlueprint } from "./schema";

export class BlueprintIntegrityError extends Error {
  readonly issues: string[];

  constructor(issues: string[]) {
    super(`Invalid case blueprint: ${issues.join("; ")}`);
    this.name = "BlueprintIntegrityError";
    this.issues = issues;
  }
}

export function validateBlueprintIntegrity(input: unknown): CaseBlueprint {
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
  const issues: string[] = [];
  const suspectIds = new Set(blueprint.suspects.map((suspect) => suspect.id));
  const clueIds = new Set(blueprint.clues.map((clue) => clue.id));
  const initialClues = blueprint.clues.filter((clue) => clue.startsUnlocked);

  if (initialClues.length < 2) {
    issues.push("clues: at least two clues must start unlocked");
  }
  if (blueprint.theme !== "custom_noir") {
    issues.push("theme: forged cases must use custom_noir");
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
    if (choice.suggestedClueId && !clueIds.has(choice.suggestedClueId)) {
      issues.push(`openingScene.choices.${index}: unknown clue ${choice.suggestedClueId}`);
    }
  }

  if (issues.length > 0) {
    throw new BlueprintIntegrityError(issues);
  }
  return blueprint;
}
