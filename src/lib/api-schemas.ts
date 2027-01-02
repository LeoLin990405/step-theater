import { z } from "zod";
import { SessionLedgerSchema } from "./schema";

const idSchema = z.string().trim().min(1).max(120);
const optionalNullableId = idSchema
  .nullish()
  .transform((value) => value ?? undefined);

export const InterrogationStanceSchema = z.enum(["measured", "press", "empathetic"]);
export type InterrogationStance = z.infer<typeof InterrogationStanceSchema>;

export const DirectorTurnRequestSchema = z.object({
  caseId: idSchema,
  caseToken: z.string().trim().min(1).max(20_000).optional(),
  ledger: SessionLedgerSchema,
  action: z.string().trim().min(1).max(500),
  targetSuspectId: optionalNullableId,
  presentedClueId: optionalNullableId,
  stance: InterrogationStanceSchema.optional(),
});

export const PuzzleSolveRequestSchema = z.object({
  caseId: idSchema,
  caseToken: z.string().trim().min(1).max(20_000).optional(),
  ledger: SessionLedgerSchema,
  attempt: z.string().trim().min(1).max(32),
});

export const AccusationRequestSchema = z.object({
  caseId: idSchema,
  caseToken: z.string().trim().min(1).max(20_000).optional(),
  ledger: SessionLedgerSchema,
  suspectId: idSchema,
  clueIds: z.array(idSchema).max(20),
  motive: z.string().trim().min(1).max(500),
});

export const ForgePuzzlePreferenceSchema = z.enum(["auto", "code_lock", "switch_board", "redacted_doc"]);
export type ForgePuzzlePreference = z.infer<typeof ForgePuzzlePreferenceSchema>;

export const ForgeTurnBudgetSchema = z.union([z.literal(10), z.literal(15), z.literal(20)]);
export type ForgeTurnBudget = z.infer<typeof ForgeTurnBudgetSchema>;

export const ForgeRequestSchema = z.object({
  premise: z.string().trim().min(10).max(240),
  maxTurns: ForgeTurnBudgetSchema.optional(),
  preferredPuzzleKind: ForgePuzzlePreferenceSchema.optional(),
});

export const CaseFromTokenRequestSchema = z.object({
  caseToken: z.string().trim().min(1).max(20_000),
});
