import { z } from "zod";

const idSchema = z.string().trim().min(1).max(120);
const shortTextSchema = z.string().trim().min(1).max(220);

function optionalNullable<T extends z.ZodType>(schema: T) {
  return schema.nullish().transform((value) => value ?? undefined);
}

export const MoodSchema = z.enum(["storm", "velvet", "tension", "revelation", "verdict"]);
export const CaseThemeSchema = z.enum([
  "maritime_noir",
  "gallery_noir",
  "custom_noir",
  "train_noir",
]);

export const ClueSchema = z.object({
  id: idSchema,
  title: z.string().trim().min(1).max(48),
  summary: shortTextSchema,
  location: z.string().trim().min(1).max(120),
  startsUnlocked: z.boolean(),
  contradicts: optionalNullable(
    z.object({
      suspectId: idSchema,
      claimKeyword: z.string().trim().min(1).max(160),
    }),
  ),
});

export const SuspectSchema = z.object({
  id: idSchema,
  name: z.string().trim().min(1).max(80),
  role: z.string().trim().min(1).max(120),
  portraitSeed: z.string().trim().min(1).max(120),
  initialComposure: z.number().int().min(0).max(100),
  publicAlibi: z.string().trim().min(1).max(600),
  secretTruth: z.string().trim().min(1).max(1200),
  motive: z.string().trim().min(1).max(1200),
});

export function normalizePuzzleAttempt(
  kind: "code_lock" | "switch_board" | "redacted_doc",
  attempt: string,
): string {
  const trimmed = attempt.trim();
  return kind === "redacted_doc" ? trimmed.toUpperCase() : trimmed;
}

export function isPuzzleSolutionSubmittable(puzzle: {
  kind: "code_lock" | "switch_board" | "redacted_doc";
  solution: string;
}): boolean {
  const solution = puzzle.solution.trim();
  switch (puzzle.kind) {
    case "code_lock":
      return /^[0-9]{4}$/.test(solution);
    case "switch_board":
      return /^[01]{3}$/.test(solution);
    case "redacted_doc":
      return /^[A-Z0-9]{4}$/.test(solution);
  }
}

export function solvePuzzleAttempt(
  puzzle: { kind: "code_lock" | "switch_board" | "redacted_doc"; solution: string },
  attempt: string,
): boolean {
  const normalizedAttempt = normalizePuzzleAttempt(puzzle.kind, attempt);
  const normalizedSolution = normalizePuzzleAttempt(puzzle.kind, puzzle.solution);
  if (!isPuzzleSolutionSubmittable({ kind: puzzle.kind, solution: normalizedAttempt })) {
    return false;
  }
  return normalizedAttempt === normalizedSolution;
}

const InlinePuzzleBaseSchema = z.object({
  id: idSchema,
  title: z.string().trim().min(1).max(120),
  prompt: z.string().trim().min(1).max(600),
  kind: z.enum(["code_lock", "switch_board", "redacted_doc"]),
  solution: z.string().trim().min(1).max(32),
  hintClueId: idSchema,
  unlocksClueId: idSchema,
  redactedLines: optionalNullable(
    z
      .array(
        z.object({
          id: idSchema,
          text: shortTextSchema,
          hiddenStamp: z.string().trim().min(1).max(120),
        }),
      )
      .max(12),
  ),
});

export const InlinePuzzleSchema = InlinePuzzleBaseSchema.superRefine((puzzle, ctx) => {
  if (!isPuzzleSolutionSubmittable(puzzle)) {
    const expected =
      puzzle.kind === "code_lock"
        ? "4 numeric digits (0-9)"
        : puzzle.kind === "switch_board"
          ? "3 binary digits (0/1)"
          : "4 uppercase alphanumeric characters (A-Z, 0-9)";
    ctx.addIssue({
      code: "custom",
      path: ["solution"],
      message: `${puzzle.kind} solution must be ${expected}`,
    });
  }
});

export const KeyContradictionSchema = z.object({
  id: idSchema,
  suspectId: idSchema,
  clueId: idSchema,
  summary: z.string().trim().min(1).max(600),
});

export const HiddenTruthSchema = z.object({
  culpritId: idSchema,
  realMotive: z.string().trim().min(1).max(1200),
  methodSummary: z.string().trim().min(1).max(1200),
  keyContradictions: z.array(KeyContradictionSchema).min(2).max(6),
});

const RecordedStatementSchema = z.object({
  suspectId: idSchema,
  quote: z.string().trim().min(1).max(480),
});

const ContradictionVerifiedSchema = z.object({
  contradictionId: idSchema,
  suspectId: idSchema,
  clueId: idSchema,
  explanation: z.string().trim().min(1).max(600),
});

const InterjectionSchema = z.object({
  suspectId: idSchema,
  speakerName: z.string().trim().min(1).max(80),
  line: z.string().trim().min(1).max(220),
});

export const StageBeatSchema = z.object({
  mood: MoodSchema,
  locationLabel: z.string().trim().min(1).max(160),
  stageDirection: z.string().trim().min(1).max(800),
  speakerId: idSchema,
  speakerName: z.string().trim().min(1).max(80),
  dialogue: z.string().trim().min(1).max(480),
  interjection: optionalNullable(InterjectionSchema),
  recordedStatement: optionalNullable(RecordedStatementSchema),
  unlockedClueIds: z.array(idSchema).max(20),
  puzzleTriggered: z.boolean(),
  contradictionVerified: optionalNullable(ContradictionVerifiedSchema),
  composureDeltas: z
    .array(
      z.object({
        suspectId: idSchema,
        delta: z.number().finite().min(-1000).max(1000),
      }),
    )
    .max(12),
  choices: z
    .array(
      z.object({
        id: idSchema,
        label: z.string().trim().min(1).max(180),
        targetSuspectId: optionalNullable(idSchema),
        suggestedClueId: optionalNullable(idSchema),
      }),
    )
    .max(10),
});

export const AccusationResultSchema = z.object({
  outcome: z.enum(["solved", "partial", "cold_case"]),
  accusedSuspectId: idSchema,
  culpritId: idSchema,
  explanation: z.string().trim().min(1).max(1600),
  score: z.number().int().min(0).max(100),
  correctCulprit: z.boolean(),
  supportingClueIds: z.array(idSchema).max(20),
  coveredContradictionIds: z.array(idSchema).max(20),
  missedContradictionIds: z.array(idSchema).max(20),
  hiddenTruth: HiddenTruthSchema,
});

export const AccusationEpilogueSchema = z.object({
  explanation: z.string().trim().min(1).max(1600),
});

export const CaseBlueprintSchema = z
  .object({
    id: idSchema,
    title: z.string().trim().min(1).max(120),
    subtitle: z.string().trim().min(1).max(180),
    setting: z.string().trim().min(1).max(600),
    premise: z.string().trim().min(1).max(1200),
    theme: CaseThemeSchema,
    maxTurns: z.number().int().min(1).max(50),
    openingScene: StageBeatSchema,
    suspects: z.array(SuspectSchema).length(3),
    clues: z.array(ClueSchema).min(5).max(7),
    puzzle: InlinePuzzleSchema,
    hiddenTruth: HiddenTruthSchema,
  })
  .superRefine((blueprint, ctx) => {
    const suspectIds = new Set(blueprint.suspects.map((suspect) => suspect.id));
    const clueIds = new Set(blueprint.clues.map((clue) => clue.id));
    const contradictionIds = new Set(
      blueprint.hiddenTruth.keyContradictions.map((contradiction) => contradiction.id),
    );

    if (suspectIds.size !== blueprint.suspects.length) {
      ctx.addIssue({ code: "custom", path: ["suspects"], message: "Suspect IDs must be unique" });
    }
    if (clueIds.size !== blueprint.clues.length) {
      ctx.addIssue({ code: "custom", path: ["clues"], message: "Clue IDs must be unique" });
    }
    if (contradictionIds.size !== blueprint.hiddenTruth.keyContradictions.length) {
      ctx.addIssue({
        code: "custom",
        path: ["hiddenTruth", "keyContradictions"],
        message: "Contradiction IDs must be unique",
      });
    }
    if (!suspectIds.has(blueprint.hiddenTruth.culpritId)) {
      ctx.addIssue({
        code: "custom",
        path: ["hiddenTruth", "culpritId"],
        message: "Culprit must reference an existing suspect",
      });
    }
    if (!clueIds.has(blueprint.puzzle.hintClueId)) {
      ctx.addIssue({
        code: "custom",
        path: ["puzzle", "hintClueId"],
        message: "Puzzle hint must reference an existing clue",
      });
    }
    if (!clueIds.has(blueprint.puzzle.unlocksClueId)) {
      ctx.addIssue({
        code: "custom",
        path: ["puzzle", "unlocksClueId"],
        message: "Puzzle reward must reference an existing clue",
      });
    }
    if (blueprint.clues.find((clue) => clue.id === blueprint.puzzle.unlocksClueId)?.startsUnlocked) {
      ctx.addIssue({
        code: "custom",
        path: ["puzzle", "unlocksClueId"],
        message: "Puzzle reward must be a locked clue",
      });
    }
    if (!blueprint.clues.some((clue) => clue.startsUnlocked)) {
      ctx.addIssue({ code: "custom", path: ["clues"], message: "At least one clue must start unlocked" });
    }

    for (const [index, contradiction] of blueprint.hiddenTruth.keyContradictions.entries()) {
      if (!suspectIds.has(contradiction.suspectId)) {
        ctx.addIssue({
          code: "custom",
          path: ["hiddenTruth", "keyContradictions", index, "suspectId"],
          message: "Contradiction suspect must exist",
        });
      }
      if (!clueIds.has(contradiction.clueId)) {
        ctx.addIssue({
          code: "custom",
          path: ["hiddenTruth", "keyContradictions", index, "clueId"],
          message: "Contradiction clue must exist",
        });
      }
    }

    const opening = blueprint.openingScene;
    if (opening.speakerId !== "narrator" && !suspectIds.has(opening.speakerId)) {
      ctx.addIssue({
        code: "custom",
        path: ["openingScene", "speakerId"],
        message: "Opening speaker must be a suspect or narrator",
      });
    }
    for (const clueId of opening.unlockedClueIds) {
      if (!clueIds.has(clueId)) {
        ctx.addIssue({
          code: "custom",
          path: ["openingScene", "unlockedClueIds"],
          message: `Opening scene references unknown clue ${clueId}`,
        });
      }
    }
  });

export const SessionLedgerSchema = z.object({
  sessionId: idSchema,
  caseId: idSchema,
  caseToken: z.string().min(1).optional(),
  turn: z.number().int().min(0).max(50),
  unlockedClueIds: z.array(idSchema),
  puzzleSolved: z.boolean(),
  puzzleSolvedTurn: z.number().int().min(0).max(50).optional(),
  verifiedContradictionIds: z.array(idSchema),
  suspectComposure: z.record(z.string(), z.number().int().min(0).max(100)),
  statements: z.array(
    z.object({
      turn: z.number().int().min(0).max(50),
      suspectId: idSchema,
      speakerName: z.string().trim().min(1).max(80),
      quote: z.string().trim().min(1).max(480),
    }),
  ),
  history: z.array(
    z.object({
      turn: z.number().int().min(0).max(50),
      playerAction: z.string().trim().min(1).max(500),
      presentedClueId: idSchema.optional(),
      beat: StageBeatSchema,
    }),
  ),
  verdict: AccusationResultSchema.optional(),
});

export const PublicClueSchema = ClueSchema.omit({ contradicts: true });
export const PublicSuspectSchema = SuspectSchema.omit({ secretTruth: true, motive: true });
export const PublicPuzzleSchema = InlinePuzzleBaseSchema.omit({ solution: true });

export const PublicCaseViewSchema = z.object({
  id: idSchema,
  title: z.string().trim().min(1).max(120),
  subtitle: z.string().trim().min(1).max(180),
  setting: z.string().trim().min(1).max(600),
  premise: z.string().trim().min(1).max(1200),
  theme: CaseThemeSchema,
  maxTurns: z.number().int().min(1).max(50),
  openingScene: StageBeatSchema,
  suspects: z.array(PublicSuspectSchema).length(3),
  clues: z.array(PublicClueSchema),
  puzzle: PublicPuzzleSchema,
});

export const PublicCaseSummarySchema = z.object({
  id: idSchema,
  title: z.string().trim().min(1).max(120),
  subtitle: z.string().trim().min(1).max(180),
  setting: z.string().trim().min(1).max(600),
  theme: CaseThemeSchema,
  maxTurns: z.number().int().min(1).max(50),
  suspectCount: z.number().int().min(3).max(3),
  clueCount: z.number().int().min(5).max(7),
  estimatedMinutes: z.number().int().min(1).max(60),
});

export type Mood = z.infer<typeof MoodSchema>;
export type CaseTheme = z.infer<typeof CaseThemeSchema>;
export type Clue = z.infer<typeof ClueSchema>;
export type Suspect = z.infer<typeof SuspectSchema>;
export type InlinePuzzle = z.infer<typeof InlinePuzzleSchema>;
export type HiddenTruth = z.infer<typeof HiddenTruthSchema>;
type StageBeatInferred = z.infer<typeof StageBeatSchema>;
type StageBeatChoiceInferred = StageBeatInferred["choices"][number];
export type StageBeatChoice = Omit<
  StageBeatChoiceInferred,
  "targetSuspectId" | "suggestedClueId"
> & {
  targetSuspectId?: string;
  suggestedClueId?: string;
};
export type StageBeat = Omit<
  StageBeatInferred,
  "interjection" | "recordedStatement" | "contradictionVerified" | "choices"
> & {
  interjection?: NonNullable<StageBeatInferred["interjection"]>;
  recordedStatement?: NonNullable<StageBeatInferred["recordedStatement"]>;
  contradictionVerified?: NonNullable<StageBeatInferred["contradictionVerified"]>;
  choices: StageBeatChoice[];
};
export type CaseBlueprint = z.infer<typeof CaseBlueprintSchema>;
export type PublicCaseView = z.infer<typeof PublicCaseViewSchema>;
export type PublicCaseSummary = z.infer<typeof PublicCaseSummarySchema>;
type SessionLedgerInferred = z.infer<typeof SessionLedgerSchema>;
export type SessionLedger = Omit<SessionLedgerInferred, "history"> & {
  history: Array<
    Omit<SessionLedgerInferred["history"][number], "beat"> & {
      beat: StageBeat;
    }
  >;
};
export type AccusationResult = z.infer<typeof AccusationResultSchema>;

export function projectPublicCase(
  blueprint: CaseBlueprint,
  unlockedClueIds?: readonly string[],
): PublicCaseView {
  const unlocked = new Set(
    unlockedClueIds ?? blueprint.clues.filter((clue) => clue.startsUnlocked).map((clue) => clue.id),
  );

  return PublicCaseViewSchema.parse({
    id: blueprint.id,
    title: blueprint.title,
    subtitle: blueprint.subtitle,
    setting: blueprint.setting,
    premise: blueprint.premise,
    theme: blueprint.theme,
    maxTurns: blueprint.maxTurns,
    openingScene: blueprint.openingScene,
    suspects: blueprint.suspects.map((suspect) => {
      const { secretTruth: _secretTruth, motive: _motive, ...publicSuspect } = suspect;
      return publicSuspect;
    }),
    clues: blueprint.clues
      .filter((clue) => unlocked.has(clue.id))
      .map((clue) => {
        const { contradicts: _contradicts, ...publicClue } = clue;
        return publicClue;
      }),
    puzzle: (() => {
      const { solution: _solution, ...publicPuzzle } = blueprint.puzzle;
      return publicPuzzle;
    })(),
  });
}

export function createInitialLedger(
  blueprint: CaseBlueprint,
  sessionId: string,
  caseToken?: string,
): SessionLedger {
  return SessionLedgerSchema.parse({
    sessionId,
    caseId: blueprint.id,
    ...(caseToken ? { caseToken } : {}),
    turn: 0,
    unlockedClueIds: blueprint.clues.filter((clue) => clue.startsUnlocked).map((clue) => clue.id),
    puzzleSolved: false,
    verifiedContradictionIds: [],
    suspectComposure: Object.fromEntries(
      blueprint.suspects.map((suspect) => [suspect.id, suspect.initialComposure]),
    ),
    statements: [],
    history: [
      {
        turn: 0,
        playerAction: "Opening scene",
        beat: blueprint.openingScene,
      },
    ],
  });
}

type JsonSchemaObject = Record<string, unknown>;

function isJsonSchemaObject(value: unknown): value is JsonSchemaObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function schemaAllowsNull(schema: unknown): boolean {
  if (!isJsonSchemaObject(schema)) return false;
  if (schema.type === "null" || schema.const === null) return true;
  if (Array.isArray(schema.type) && schema.type.includes("null")) return true;
  if (Array.isArray(schema.enum) && schema.enum.includes(null)) return true;
  for (const key of ["anyOf", "oneOf"] as const) {
    const variants = schema[key];
    if (Array.isArray(variants) && variants.some(schemaAllowsNull)) return true;
  }
  return false;
}

function makeStrictJsonSchema(schema: unknown): unknown {
  if (Array.isArray(schema)) {
    return schema.map(makeStrictJsonSchema);
  }
  if (!isJsonSchemaObject(schema)) {
    return schema;
  }

  const result: JsonSchemaObject = { ...schema };
  delete result.$schema;
  if (isJsonSchemaObject(schema.items)) {
    result.items = makeStrictJsonSchema(schema.items);
  }
  for (const key of ["anyOf", "oneOf", "allOf"] as const) {
    const variants = schema[key];
    if (Array.isArray(variants)) {
      result[key] = variants.map(makeStrictJsonSchema);
    }
  }

  if (isJsonSchemaObject(schema.properties)) {
    const originallyRequired = new Set(
      Array.isArray(schema.required)
        ? schema.required.filter((item): item is string => typeof item === "string")
        : [],
    );
    const properties: JsonSchemaObject = {};
    for (const [key, propertySchema] of Object.entries(schema.properties)) {
      const strictProperty = makeStrictJsonSchema(propertySchema);
      properties[key] = originallyRequired.has(key) || schemaAllowsNull(strictProperty)
        ? strictProperty
        : { anyOf: [strictProperty, { type: "null" }] };
    }
    result.properties = properties;
    result.required = Object.keys(properties);
    result.additionalProperties = false;
  }

  return result;
}

export const STAGE_BEAT_JSON_SCHEMA = makeStrictJsonSchema(
  z.toJSONSchema(StageBeatSchema, { target: "draft-7", io: "input" }),
) as JsonSchemaObject;

export const CASE_BLUEPRINT_JSON_SCHEMA = makeStrictJsonSchema(
  z.toJSONSchema(CaseBlueprintSchema, { target: "draft-7", io: "input" }),
) as JsonSchemaObject;

export const ACCUSATION_RESULT_JSON_SCHEMA = makeStrictJsonSchema(
  z.toJSONSchema(AccusationResultSchema, { target: "draft-7", io: "input" }),
) as JsonSchemaObject;

export const ACCUSATION_EPILOGUE_JSON_SCHEMA = makeStrictJsonSchema(
  z.toJSONSchema(AccusationEpilogueSchema, { target: "draft-7", io: "input" }),
) as JsonSchemaObject;
