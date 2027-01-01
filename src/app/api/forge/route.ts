import { ForgeRequestSchema } from "../../../lib/api-schemas";
import { ApiError, handleApiError, jsonResponse, parseRequest, readJson } from "../../../lib/api-utils";
import { getRuntimeConfig } from "../../../lib/config";
import { runMockForge } from "../../../lib/mock-director";
import { sealBlueprint } from "../../../lib/sealed-token";
import { CASE_BLUEPRINT_JSON_SCHEMA, CaseBlueprintSchema, projectPublicCase } from "../../../lib/schema";
import { callStep5Structured } from "../../../lib/stepfun-client";
import { buildForgeMessages } from "../../../lib/stepfun-prompts";
import { BlueprintIntegrityError, validateBlueprintIntegrity } from "../../../lib/validate-blueprint";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(request: Request) {
  try {
    const input = parseRequest(ForgeRequestSchema, await readJson(request));
    const config = getRuntimeConfig();
    let blueprint;

    if (config.allowMock) {
      blueprint = runMockForge(input.premise);
    } else {
      if (!config.apiKey) {
        throw new ApiError("UPSTREAM_UNAVAILABLE", "STEPFUN_API_KEY is not configured", 503, true);
      }
      const result = await callStep5Structured({
        schema: CaseBlueprintSchema,
        jsonSchemaName: "case_blueprint",
        jsonSchema: CASE_BLUEPRINT_JSON_SCHEMA,
        messages: buildForgeMessages(input.premise),
        temperature: 0.7,
        reasoningEffort: config.reasoningEffort ?? "low",
        timeoutMs: 75_000,
        config,
      });
      blueprint = result.data;
    }

    const validated = validateBlueprintIntegrity(blueprint);
    const caseToken = sealBlueprint(validated);
    return jsonResponse({
      ok: true,
      caseView: projectPublicCase(validated),
      caseToken,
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
