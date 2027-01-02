import { DirectorTurnRequestSchema } from "../../../../lib/api-schemas";
import { ApiError, handleApiError, jsonResponse, parseRequest, readJson } from "../../../../lib/api-utils";
import { getRuntimeConfig } from "../../../../lib/config";
import { applyContinuityGuard } from "../../../../lib/continuity-guard";
import { runMockTurn } from "../../../../lib/mock-director";
import { resolveCase } from "../../../../lib/resolve-case";
import {
  STAGE_BEAT_JSON_SCHEMA,
  StageBeatSchema,
  projectPublicCase,
  type StageBeat,
} from "../../../../lib/schema";
import { ROUTE_TOTAL_BUDGET_MS } from "../../../../lib/forge-timing";
import { callStep5Structured, type Step5Usage } from "../../../../lib/stepfun-client";
import { buildTurnMessages } from "../../../../lib/stepfun-prompts";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(request: Request) {
  const deadlineAt = performance.now() + ROUTE_TOTAL_BUDGET_MS;
  try {
    const input = parseRequest(DirectorTurnRequestSchema, await readJson(request));
    const blueprint = resolveCase(input);
    if (input.ledger.caseId !== input.caseId) {
      throw new ApiError("LEDGER_CASE_MISMATCH", "The ledger belongs to a different case", 400);
    }
    if (input.ledger.verdict) {
      throw new ApiError("GAME_FINISHED", "The verdict has already been recorded", 409);
    }
    if (input.ledger.turn >= blueprint.maxTurns) {
      throw new ApiError("TURN_LIMIT_REACHED", "This episode has reached its turn limit", 409);
    }

    const config = getRuntimeConfig();
    let rawBeat: StageBeat;
    let engine: "mock" | "step5";
    let repaired = false;
    let latencyMs = 0;
    let usage: Step5Usage = {
      promptTokens: 0,
      completionTokens: 0,
      totalTokens: 0,
      cachedTokens: 0,
      reasoningTokens: 0,
    };

    if (config.allowMock) {
      rawBeat = runMockTurn(blueprint, input.ledger, {
        action: input.action,
        targetSuspectId: input.targetSuspectId,
        presentedClueId: input.presentedClueId,
        ...(input.stance ? { stance: input.stance } : {}),
      });
      engine = "mock";
    } else {
      if (!config.apiKey) {
        throw new ApiError("UPSTREAM_UNAVAILABLE", "STEPFUN_API_KEY is not configured", 503, true);
      }
      const result = await callStep5Structured({
        schema: StageBeatSchema,
        jsonSchemaName: "stage_beat",
        jsonSchema: STAGE_BEAT_JSON_SCHEMA,
        messages: buildTurnMessages(blueprint, input.ledger, {
          action: input.action,
          targetSuspectId: input.targetSuspectId,
          presentedClueId: input.presentedClueId,
          ...(input.stance ? { stance: input.stance } : {}),
        }),
        temperature: 0.4,
        reasoningEffort: config.reasoningEffort ?? "low",
        timeoutMs: 45_000,
        deadlineAt,
        config,
      });
      rawBeat = result.data;
      engine = "step5";
      repaired = result.repaired;
      latencyMs = result.latencyMs;
      usage = result.usage;
    }

    const guarded = applyContinuityGuard(
      blueprint,
      input.ledger,
      rawBeat,
      input.action,
      input.presentedClueId,
      input.targetSuspectId,
    );
    if (input.caseToken) {
      guarded.nextLedger.caseToken = input.caseToken;
    }

    return jsonResponse({
      ok: true,
      beat: guarded.sanitizedBeat,
      nextLedger: guarded.nextLedger,
      clues: projectPublicCase(blueprint, guarded.nextLedger.unlockedClueIds).clues,
      meta: {
        engine,
        model: config.model,
        repaired,
        latencyMs,
        violations: guarded.violations,
        usage,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
