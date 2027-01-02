import { ForgeRequestSchema } from "../../../lib/api-schemas";
import { ApiError, handleApiError, jsonResponse, parseRequest, readJson } from "../../../lib/api-utils";
import { getRuntimeConfig } from "../../../lib/config";
import { runMockForge } from "../../../lib/mock-director";
import { sealBlueprint } from "../../../lib/sealed-token";
import {
  CASE_BLUEPRINT_JSON_SCHEMA,
  projectPublicCase,
  type CaseBlueprint,
} from "../../../lib/schema";
import { forgeCaseWithTimeoutHedge, type ForgeHedgeResult } from "../../../lib/forge-runner";
import { buildForgeMessages } from "../../../lib/stepfun-prompts";
import {
  BlueprintIntegrityError,
  createForgedCaseBlueprintSchema,
  validateBlueprintIntegrity,
} from "../../../lib/validate-blueprint";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(request: Request) {
  try {
    const input = parseRequest(ForgeRequestSchema, await readJson(request));
    const config = getRuntimeConfig();
    let blueprint: CaseBlueprint;
    let meta: Pick<
      ForgeHedgeResult<CaseBlueprint>,
      "latencyMs" | "attempts" | "retriedAfterTimeout" | "repaired" | "usage"
    > | undefined;

    const forgeOptions = {
      ...(input.maxTurns ? { maxTurns: input.maxTurns } : {}),
      ...(input.preferredPuzzleKind ? { preferredPuzzleKind: input.preferredPuzzleKind } : {}),
    };

    if (config.allowMock) {
      blueprint = runMockForge(input.premise, forgeOptions);
    } else {
      if (!config.apiKey) {
        throw new ApiError("UPSTREAM_UNAVAILABLE", "STEPFUN_API_KEY is not configured", 503, true);
      }
      const result = await forgeCaseWithTimeoutHedge({
        schema: createForgedCaseBlueprintSchema({
          ...(input.preferredPuzzleKind ? { preferredPuzzleKind: input.preferredPuzzleKind } : {}),
        }),
        jsonSchemaName: "case_blueprint",
        jsonSchema: CASE_BLUEPRINT_JSON_SCHEMA,
        messages: buildForgeMessages(input.premise, forgeOptions),
        temperature: 0.7,
        reasoningEffort: config.reasoningEffort ?? "low",
        config,
      });
      blueprint = result.data;
      if (input.maxTurns) {
        blueprint = { ...blueprint, maxTurns: input.maxTurns };
      }
      meta = {
        latencyMs: result.latencyMs,
        attempts: result.attempts,
        retriedAfterTimeout: result.retriedAfterTimeout,
        repaired: result.repaired,
        usage: result.usage,
      };
    }

    const validated = validateBlueprintIntegrity(blueprint, {
      ...(input.preferredPuzzleKind ? { preferredPuzzleKind: input.preferredPuzzleKind } : {}),
    });
    const caseToken = sealBlueprint(validated);
    return jsonResponse({
      ok: true,
      caseView: projectPublicCase(validated),
      caseToken,
      ...(meta ? { meta } : {}),
    });
  } catch (error) {
    if (error instanceof BlueprintIntegrityError) {
      return handleApiError(
        new ApiError("INVALID_BLUEPRINT", "Step 5 returned a structurally invalid case blueprint", 422),
      );
    }
    return handleApiError(error);
  }
}
