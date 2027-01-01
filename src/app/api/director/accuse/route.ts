import { AccusationRequestSchema } from "../../../../lib/api-schemas";
import { ApiError, handleApiError, jsonResponse, parseRequest, readJson } from "../../../../lib/api-utils";
import { getRuntimeConfig } from "../../../../lib/config";
import { resolveCase } from "../../../../lib/resolve-case";
import {
  ACCUSATION_EPILOGUE_JSON_SCHEMA,
  AccusationEpilogueSchema,
} from "../../../../lib/schema";
import { ROUTE_TOTAL_BUDGET_MS } from "../../../../lib/forge-timing";
import { callStep5Structured } from "../../../../lib/stepfun-client";
import { buildAccusationMessages } from "../../../../lib/stepfun-prompts";
import { gradeAccusation } from "../../../../lib/verdict";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(request: Request) {
  const deadlineAt = performance.now() + ROUTE_TOTAL_BUDGET_MS;
  try {
    const input = parseRequest(AccusationRequestSchema, await readJson(request));
    const blueprint = resolveCase(input);
    if (input.ledger.caseId !== input.caseId) {
      throw new ApiError("LEDGER_CASE_MISMATCH", "The ledger belongs to a different case", 400);
    }
    if (input.ledger.verdict) {
      throw new ApiError("GAME_FINISHED", "The verdict has already been recorded", 409);
    }
    if (!blueprint.suspects.some((suspect) => suspect.id === input.suspectId)) {
      throw new ApiError("INVALID_SUSPECT", "The accused suspect does not exist", 400);
    }
    const clueIds = new Set(blueprint.clues.map((clue) => clue.id));
    if (input.clueIds.some((clueId) => !clueIds.has(clueId))) {
      throw new ApiError("INVALID_CLUE", "The accusation references an unknown clue", 400);
    }

    const config = getRuntimeConfig();
    let narrativeExplanation: string | undefined;
    if (!config.allowMock) {
      if (!config.apiKey) {
        throw new ApiError("UPSTREAM_UNAVAILABLE", "STEPFUN_API_KEY is not configured", 503, true);
      }
      const result = await callStep5Structured({
        schema: AccusationEpilogueSchema,
        jsonSchemaName: "accusation_epilogue",
        jsonSchema: ACCUSATION_EPILOGUE_JSON_SCHEMA,
        messages: buildAccusationMessages(blueprint, input.ledger, {
          suspectId: input.suspectId,
          clueIds: input.clueIds,
          motive: input.motive,
        }),
        temperature: 0.4,
        reasoningEffort: config.reasoningEffort ?? "low",
        timeoutMs: 45_000,
        deadlineAt,
        config,
      });
      narrativeExplanation = result.data.explanation;
    }

    const verdict = gradeAccusation(
      blueprint,
      input.ledger,
      {
        suspectId: input.suspectId,
        clueIds: input.clueIds,
        motive: input.motive,
      },
      narrativeExplanation,
    );
    return jsonResponse({ ok: true, verdict });
  } catch (error) {
    return handleApiError(error);
  }
}
