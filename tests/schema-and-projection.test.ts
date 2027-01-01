import { describe, expect, it } from "vitest";
import { FLAGSHIP_CASES, getFlagshipCase, listFlagshipSummaries } from "../src/cases";
import {
  ACCUSATION_EPILOGUE_JSON_SCHEMA,
  CASE_BLUEPRINT_JSON_SCHEMA,
  AccusationEpilogueSchema,
  CaseBlueprintSchema,
  PublicCaseViewSchema,
  STAGE_BEAT_JSON_SCHEMA,
  StageBeatSchema,
  createInitialLedger,
  projectPublicCase,
} from "../src/lib/schema";

type JsonSchemaObject = Record<string, unknown>;
type JsonPath = Array<string | number>;

function isRecord(value: unknown): value is JsonSchemaObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function schemaAllowsNull(schema: unknown): boolean {
  if (!isRecord(schema)) return false;
  if (schema.type === "null" || schema.const === null) return true;
  if (Array.isArray(schema.type) && schema.type.includes("null")) return true;
  if (Array.isArray(schema.enum) && schema.enum.includes(null)) return true;
  return ["anyOf", "oneOf"].some((key) => {
    const variants = schema[key];
    return Array.isArray(variants) && variants.some(schemaAllowsNull);
  });
}

function collectNullablePaths(schema: unknown, value: unknown, path: JsonPath = []): JsonPath[] {
  if (Array.isArray(value) && isRecord(schema)) {
    return value.flatMap((item, index) =>
      collectNullablePaths(schema.items, item, [...path, index]),
    );
  }
  if (!isRecord(value) || !isRecord(schema) || !isRecord(schema.properties)) return [];

  return Object.entries(schema.properties).flatMap(([key, propertySchema]) => {
    const propertyPath = [...path, key];
    const nullablePath = schemaAllowsNull(propertySchema) ? [propertyPath] : [];
    if (!(key in value)) return nullablePath;
    return [
      ...nullablePath,
      ...collectNullablePaths(propertySchema, value[key], propertyPath),
    ];
  });
}

function withNullAtPath(value: unknown, path: JsonPath): unknown {
  const clone = structuredClone(value);
  let cursor = clone as Record<string | number, unknown>;
  for (const [index, segment] of path.entries()) {
    if (index === path.length - 1) {
      cursor[segment] = null;
    } else {
      cursor = cursor[segment] as Record<string | number, unknown>;
    }
  }
  return clone;
}

describe("typed case schema and public projection", () => {
  it("validates all flagship cases and their referential integrity", () => {
    expect(FLAGSHIP_CASES).toHaveLength(3);

    for (const blueprint of FLAGSHIP_CASES) {
      expect(() => CaseBlueprintSchema.parse(blueprint)).not.toThrow();
      expect(blueprint.suspects).toHaveLength(3);
      expect(blueprint.clues.length).toBeGreaterThanOrEqual(5);
      expect(blueprint.clues.length).toBeLessThanOrEqual(7);
      expect(blueprint.hiddenTruth.keyContradictions).toHaveLength(2);
    }
  });

  it("rejects dangling culprit and puzzle references", () => {
    const blueprint = getFlagshipCase("last-signal-deck-4");
    const badCulprit = structuredClone(blueprint);
    badCulprit.hiddenTruth.culpritId = "suspect_ghost";
    expect(() => CaseBlueprintSchema.parse(badCulprit)).toThrow();

    const badPuzzle = structuredClone(blueprint);
    badPuzzle.puzzle.unlocksClueId = "clue_ghost";
    expect(() => CaseBlueprintSchema.parse(badPuzzle)).toThrow();
  });

  it("never serializes server-only truth or locked clue summaries", () => {
    const blueprint = getFlagshipCase("last-signal-deck-4");
    const publicView = projectPublicCase(blueprint);
    const serialized = JSON.stringify(publicView);

    expect(PublicCaseViewSchema.safeParse(publicView).success).toBe(true);
    expect(serialized).not.toContain("hiddenTruth");
    expect(serialized).not.toContain("secretTruth");
    expect(serialized).not.toContain("culpritId");
    expect(serialized).not.toContain("motive");
    expect(serialized).not.toContain("solution");
    expect(serialized).not.toContain("contradicts");

    for (const clue of blueprint.clues.filter((item) => !item.startsUnlocked)) {
      expect(serialized).not.toContain(clue.summary);
    }

    const withUnlocked = projectPublicCase(blueprint, ["clue_burnt_relay", "clue_micro_shear"]);
    expect(withUnlocked.clues.map((clue) => clue.id)).toEqual(["clue_burnt_relay", "clue_micro_shear"]);
    expect(JSON.stringify(withUnlocked)).not.toContain(blueprint.hiddenTruth.realMotive);
  });

  it("creates a deterministic initial ledger from public starting clues", () => {
    const blueprint = getFlagshipCase("velvet-auction");
    const ledger = createInitialLedger(blueprint, "session_test", "case_token");

    expect(ledger).toMatchObject({
      sessionId: "session_test",
      caseId: blueprint.id,
      caseToken: "case_token",
      turn: 0,
      puzzleSolved: false,
      verifiedContradictionIds: [],
      statements: [],
    });
    expect(ledger.unlockedClueIds).toEqual(
      blueprint.clues.filter((clue) => clue.startsUnlocked).map((clue) => clue.id),
    );
    expect(ledger.suspectComposure).toEqual(
      Object.fromEntries(blueprint.suspects.map((suspect) => [suspect.id, suspect.initialComposure])),
    );
    expect(ledger.history).toHaveLength(1);
    expect(ledger.history[0]?.beat).toEqual(blueprint.openingScene);
  });

  it("projects the Orient Sleeper redacted manifest without shipping its solution", () => {
    const blueprint = getFlagshipCase("midnight-sleeper");
    const publicView = projectPublicCase(blueprint);
    const serialized = JSON.stringify(publicView);

    expect(blueprint.theme).toBe("train_noir");
    expect(blueprint.setting).toContain("beside an untouched brandy glass");
    expect(blueprint.setting).not.toContain("beside a untouched brandy glass");
    expect(blueprint.puzzle.kind).toBe("redacted_doc");
    expect(blueprint.clues).toHaveLength(6);
    expect(blueprint.hiddenTruth.keyContradictions).toHaveLength(2);
    expect(publicView.puzzle.redactedLines).toEqual(blueprint.puzzle.redactedLines);
    expect(serialized).not.toContain('"solution"');
    expect(serialized).not.toContain(blueprint.puzzle.solution);
    expect(serialized).not.toContain("hiddenTruth");
  });

  it("lists only safe flagship summaries", () => {
    const summaries = listFlagshipSummaries();
    expect(summaries).toHaveLength(3);
    expect(summaries[0]).toMatchObject({
      id: "last-signal-deck-4",
      title: "The Last Signal on Deck 4",
      suspectCount: 3,
    });
    expect(JSON.stringify(summaries)).not.toContain("hiddenTruth");
    expect(JSON.stringify(summaries)).not.toContain("secretTruth");
  });

  it("exports strict JSON Schemas with every property required", () => {
    for (const schema of [STAGE_BEAT_JSON_SCHEMA, CASE_BLUEPRINT_JSON_SCHEMA]) {
      expect(schema.additionalProperties).toBe(false);
      expect(schema.required).toEqual(Object.keys(schema.properties as Record<string, unknown>));
    }

    const stageProperties = STAGE_BEAT_JSON_SCHEMA.properties as Record<string, { anyOf?: unknown[] }>;
    expect(stageProperties.recordedStatement?.anyOf).toHaveLength(2);
    expect(stageProperties.recordedStatement?.anyOf?.[1]).toEqual({ type: "null" });
  });

  it("accepts null for every property marked nullable by each strict JSON Schema", () => {
    const blueprint = getFlagshipCase("midnight-sleeper");
    const suites = [
      {
        name: "StageBeat",
        schema: STAGE_BEAT_JSON_SCHEMA,
        zodSchema: StageBeatSchema,
        sample: blueprint.openingScene,
      },
      {
        name: "CaseBlueprint",
        schema: CASE_BLUEPRINT_JSON_SCHEMA,
        zodSchema: CaseBlueprintSchema,
        sample: blueprint,
      },
      {
        name: "AccusationEpilogue",
        schema: ACCUSATION_EPILOGUE_JSON_SCHEMA,
        zodSchema: AccusationEpilogueSchema,
        sample: { explanation: "The curtain falls." },
      },
    ];

    for (const suite of suites) {
      const paths = collectNullablePaths(suite.schema, suite.sample);
      for (const path of paths) {
        expect(
          () => suite.zodSchema.parse(withNullAtPath(suite.sample, path)),
          `${suite.name}.${path.join(".")} must accept JSON Schema null`,
        ).not.toThrow();
      }
    }

    expect(collectNullablePaths(CASE_BLUEPRINT_JSON_SCHEMA, blueprint)).toContainEqual([
      "puzzle",
      "redactedLines",
    ]);
  });

  it("accepts strict-mode null optionals without duplicate null anyOf wrappers", () => {
    const parsed = StageBeatSchema.parse({
      mood: "tension",
      locationLabel: "Deck 4 service lift",
      stageDirection: "The lift motor cools in the dark.",
      speakerId: "suspect_voss",
      speakerName: "Henrik Voss",
      dialogue: "I never left the engine room.",
      recordedStatement: null,
      interjection: null,
      unlockedClueIds: [],
      puzzleTriggered: false,
      contradictionVerified: null,
      composureDeltas: [],
      choices: [
        {
          id: "ask_lind",
          label: "Question Dr. Lind",
          targetSuspectId: null,
          suggestedClueId: null,
        },
      ],
    });

    expect(parsed.recordedStatement).toBeUndefined();
    expect(parsed.interjection).toBeUndefined();
    expect(parsed.contradictionVerified).toBeUndefined();
    expect(parsed.choices[0]?.targetSuspectId).toBeUndefined();
    expect(parsed.choices[0]?.suggestedClueId).toBeUndefined();
    expect(STAGE_BEAT_JSON_SCHEMA).not.toHaveProperty("$schema");

    const properties = STAGE_BEAT_JSON_SCHEMA.properties as Record<
      string,
      { anyOf?: Array<Record<string, unknown>> }
    >;
    const choiceProperties = (
      properties.choices as { items: { properties: Record<string, { anyOf?: unknown[] }> } }
    ).items.properties;
    for (const property of [
      properties.recordedStatement,
      properties.interjection,
      properties.contradictionVerified,
      choiceProperties.targetSuspectId,
      choiceProperties.suggestedClueId,
    ]) {
      expect(property?.anyOf).toHaveLength(2);
      expect(property?.anyOf?.[1]).toEqual({ type: "null" });
      expect(property?.anyOf?.[0]).not.toHaveProperty("anyOf");
    }
  });

  it("validates nullable ensemble interjections and exposes them in the strict JSON Schema", () => {
    const interjection = {
      suspectId: "suspect_lind",
      speakerName: "Dr. Clara Lind",
      line: "If the lift moved, the log must have moved with it.",
    };
    const parsed = StageBeatSchema.parse({
      ...getFlagshipCase("last-signal-deck-4").openingScene,
      interjection,
    });

    expect(parsed.interjection).toEqual(interjection);
    expect(
      StageBeatSchema.parse({ ...getFlagshipCase("last-signal-deck-4").openingScene, interjection: null })
        .interjection,
    ).toBeUndefined();
    expect(() =>
      StageBeatSchema.parse({
        ...getFlagshipCase("last-signal-deck-4").openingScene,
        interjection: { ...interjection, line: "x".repeat(221) },
      }),
    ).toThrow();

    const properties = STAGE_BEAT_JSON_SCHEMA.properties as Record<
      string,
      { anyOf?: Array<Record<string, unknown>> }
    >;
    expect(properties.interjection?.anyOf).toHaveLength(2);
    expect(properties.interjection?.anyOf?.[1]).toEqual({ type: "null" });
    expect(STAGE_BEAT_JSON_SCHEMA.required).toContain("interjection");
  });

  it("does not print the Velvet Auction switch solution in the puzzle prompt", () => {
    const blueprint = getFlagshipCase("velvet-auction");
    expect(blueprint.puzzle.prompt).not.toContain("1–0–1");
    expect(blueprint.puzzle.prompt).toContain("21:08 Blackout Log");
  });

  it("uses a lightweight strict schema for the accusation epilogue", () => {
    expect(AccusationEpilogueSchema.parse({ explanation: "The curtain falls." })).toEqual({
      explanation: "The curtain falls.",
    });
    expect(ACCUSATION_EPILOGUE_JSON_SCHEMA).toMatchObject({
      additionalProperties: false,
      required: ["explanation"],
    });
    expect(ACCUSATION_EPILOGUE_JSON_SCHEMA).not.toHaveProperty("$schema");
    expect(Object.keys(ACCUSATION_EPILOGUE_JSON_SCHEMA.properties as Record<string, unknown>)).toEqual([
      "explanation",
    ]);
  });
});
