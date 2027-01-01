import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as forge } from "../src/app/api/forge/route";
import { POST as accuse } from "../src/app/api/director/accuse/route";
import { POST as turn } from "../src/app/api/director/turn/route";
import { runMockForge } from "../src/lib/mock-director";
import { unsealBlueprint } from "../src/lib/sealed-token";
import { createInitialLedgerFromPublicCase } from "../src/lib/storage";
import {
  BlueprintIntegrityError,
  validateBlueprintIntegrity,
} from "../src/lib/validate-blueprint";
import { buildForgeMessages } from "../src/lib/stepfun-prompts";
import { forgeCaseWithTimeoutHedge } from "../src/lib/forge-runner";
import {
  Step5SchemaError,
  Step5UpstreamError,
  type CallStep5StructuredOptions,
  type Step5StructuredResult,
} from "../src/lib/stepfun-client";
import { CASE_BLUEPRINT_JSON_SCHEMA, CaseBlueprintSchema } from "../src/lib/schema";

function post(handler: (request: Request) => Promise<Response>, body: unknown): Promise<Response> {
  return handler(
    new Request("http://localhost/api/test", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    }),
  );
}

type MockForge = ReturnType<typeof runMockForge>;
type ForgeStep5Call = (
  options: CallStep5StructuredOptions<MockForge>,
) => Promise<Step5StructuredResult<MockForge>>;

function successfulForge(): Step5StructuredResult<MockForge> {
  return {
    data: runMockForge("A stolen painting during a Vienna blackout."),
    repaired: false,
    usage: {
      promptTokens: 1200,
      completionTokens: 800,
      totalTokens: 2000,
      cachedTokens: 600,
      reasoningTokens: 120,
    },
    latencyMs: 100,
  };
}

function runnerOptions(callStep5: ForgeStep5Call, now: () => number = () => 0) {
  return {
    schema: CaseBlueprintSchema,
    jsonSchemaName: "case_blueprint",
    jsonSchema: CASE_BLUEPRINT_JSON_SCHEMA,
    messages: buildForgeMessages("A stolen painting during a Vienna blackout."),
    temperature: 0.7,
    config: {
      apiKey: "test-key",
      baseUrl: "https://api.stepfun.test/v1",
      model: "step-5",
      secret: undefined,
      allowMock: false,
      mode: "live" as const,
    },
    callStep5,
    now,
  };
}

describe("Task 27 bounded Forge timeout hedge", () => {
  it("returns a fast single-attempt result with bounded timeout and metadata", async () => {
    let clock = 0;
    const result = successfulForge();
    const callStep5 = vi.fn<ForgeStep5Call>().mockImplementation(async () => {
      clock = 125;
      return result;
    });

    await expect(
      forgeCaseWithTimeoutHedge(runnerOptions(callStep5, () => clock)),
    ).resolves.toEqual({
      data: result.data,
      latencyMs: 125,
      repaired: false,
      usage: result.usage,
      attempts: 1,
      retriedAfterTimeout: false,
    });
    expect(callStep5).toHaveBeenCalledOnce();
    expect(callStep5.mock.calls[0]?.[0].timeoutMs).toBe(32_000);
  });

  it("retries only a timeout and caps the second attempt at 25 seconds", async () => {
    let clock = 0;
    const result = successfulForge();
    const callStep5 = vi.fn<ForgeStep5Call>()
      .mockImplementationOnce(async () => {
        clock = 31_500;
        throw new Step5UpstreamError("timed out", { kind: "timeout", code: "UPSTREAM_TIMEOUT" });
      })
      .mockImplementationOnce(async () => {
        clock = 55_500;
        return result;
      });

    await expect(
      forgeCaseWithTimeoutHedge(runnerOptions(callStep5, () => clock)),
    ).resolves.toMatchObject({
      data: result.data,
      latencyMs: 55_500,
      attempts: 2,
      retriedAfterTimeout: true,
    });
    expect(callStep5.mock.calls.map(([options]) => options.timeoutMs)).toEqual([32_000, 25_000]);
  });

  it("uses only the remaining total budget when the first timeout consumed more than 32 seconds", async () => {
    let clock = 0;
    const callStep5 = vi.fn<ForgeStep5Call>()
      .mockImplementationOnce(async () => {
        clock = 52_000;
        throw new Step5UpstreamError("timed out", { kind: "timeout" });
      })
      .mockResolvedValueOnce(successfulForge());

    await forgeCaseWithTimeoutHedge({
      ...runnerOptions(callStep5, () => clock),
      firstAttemptTimeoutMs: 50_000,
    });

    expect(callStep5.mock.calls.map(([options]) => options.timeoutMs)).toEqual([50_000, 5_000]);
  });

  it.each([
    ["http", new Step5UpstreamError("HTTP 500", { status: 500, kind: "http" })],
    ["network", new Step5UpstreamError("network", { kind: "network" })],
    ["configuration", new Step5UpstreamError("configuration", { kind: "configuration" })],
    ["schema", new Step5SchemaError("invalid schema")],
  ])("propagates %s failures immediately without retrying", async (_label, error) => {
    const callStep5 = vi.fn<ForgeStep5Call>().mockRejectedValue(error);

    await expect(forgeCaseWithTimeoutHedge(runnerOptions(callStep5))).rejects.toBe(error);
    expect(callStep5).toHaveBeenCalledOnce();
  });

  it("propagates the second timeout after exactly two attempts", async () => {
    const secondTimeout = new Step5UpstreamError("second timeout", { kind: "timeout" });
    const callStep5 = vi.fn<ForgeStep5Call>()
      .mockRejectedValueOnce(new Step5UpstreamError("first timeout", { kind: "timeout" }))
      .mockRejectedValueOnce(secondTimeout);

    await expect(forgeCaseWithTimeoutHedge(runnerOptions(callStep5))).rejects.toBe(secondTimeout);
    expect(callStep5).toHaveBeenCalledTimes(2);
  });

  it("retries cleanly with real callStep5Structured when fractional ms remain and rejects sub-1ms remainders (#03, #04, #05)", async () => {
    let clock = 0;
    const forged = runMockForge("A poisoned espresso during a chess tiebreak in Prague.");
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockImplementationOnce(async () => {
        clock = 32_004.5;
        throw new DOMException("First attempt timed out", "TimeoutError");
      })
      .mockImplementationOnce(async () => {
        clock = 44_000.25;
        return new Response(
          JSON.stringify({
            choices: [{ message: { content: JSON.stringify(forged) } }],
            usage: { prompt_tokens: 100, completion_tokens: 50, total_tokens: 150 },
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      });

    const result = await forgeCaseWithTimeoutHedge({
      schema: CaseBlueprintSchema,
      jsonSchemaName: "case_blueprint",
      jsonSchema: CASE_BLUEPRINT_JSON_SCHEMA,
      messages: buildForgeMessages(forged.premise),
      temperature: 0.7,
      config: {
        apiKey: "test-key",
        baseUrl: "https://api.stepfun.ai/v1",
        model: "step-5",
        secret: "forge-test-secret",
        allowMock: false,
        mode: "live",
      },
      fetchImpl,
      now: () => clock,
    });

    expect(result.attempts).toBe(2);
    expect(result.retriedAfterTimeout).toBe(true);
    expect(fetchImpl).toHaveBeenCalledTimes(2);

    // Sub-1ms remaining budget stops cleanly without RangeError
    clock = 0;
    const exhaustedFetch = vi.fn<typeof fetch>().mockImplementationOnce(async () => {
      clock = 56_999.5;
      throw new DOMException("First attempt timed out", "TimeoutError");
    });
    const exhausted = await forgeCaseWithTimeoutHedge({
      schema: CaseBlueprintSchema,
      jsonSchemaName: "case_blueprint",
      jsonSchema: CASE_BLUEPRINT_JSON_SCHEMA,
      messages: buildForgeMessages(forged.premise),
      temperature: 0.7,
      config: {
        apiKey: "test-key",
        baseUrl: "https://api.stepfun.ai/v1",
        model: "step-5",
        secret: "forge-test-secret",
        allowMock: false,
        mode: "live",
      },
      fetchImpl: exhaustedFetch,
      now: () => clock,
    }).catch((caught: unknown) => caught);

    expect(exhausted).toMatchObject({
      name: "Step5UpstreamError",
      code: "UPSTREAM_TIMEOUT",
      kind: "timeout",
    });
    expect(exhaustedFetch).toHaveBeenCalledOnce();
  });
});

describe("Episode Forge", () => {
  beforeEach(() => {
    vi.stubEnv("STEP_THEATER_ALLOW_MOCK", "1");
    vi.stubEnv("STEPFUN_API_KEY", "");
    vi.stubEnv("STEP_THEATER_SECRET", "forge-test-secret");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("rejects premises shorter than 10 or longer than 240 characters", async () => {
    const short = await post(forge, { premise: "too short" });
    const long = await post(forge, { premise: "x".repeat(241) });

    expect(short.status).toBe(400);
    expect(long.status).toBe(400);
  });

  it("normalizes any forged theme to custom_noir before integrity validation", () => {
    const blueprint = structuredClone(runMockForge("A stolen painting during a Vienna blackout."));

    expect(validateBlueprintIntegrity({ ...blueprint, theme: "maritime_noir" }).theme).toBe(
      "custom_noir",
    );
    expect(validateBlueprintIntegrity({ ...blueprint, theme: "orbital_noir" }).theme).toBe(
      "custom_noir",
    );
  });

  it("explicitly asks the forge director to emit the custom_noir theme", () => {
    const messages = buildForgeMessages("A missing astronaut aboard an orbital greenhouse.");

    expect(messages[0]?.content).toContain('"theme": "custom_noir"');
  });

  it("catches dangling culprits, puzzle rewards, and zero initial clues", () => {
    const badCulprit = structuredClone(runMockForge("A stolen painting during a Vienna blackout."));
    badCulprit.hiddenTruth.culpritId = "suspect_ghost";
    expect(() => validateBlueprintIntegrity(badCulprit)).toThrow(BlueprintIntegrityError);

    const badPuzzle = structuredClone(runMockForge("A stolen painting during a Vienna blackout."));
    badPuzzle.puzzle.unlocksClueId = "clue_ghost";
    expect(() => validateBlueprintIntegrity(badPuzzle)).toThrow(BlueprintIntegrityError);

    const noInitialClues = structuredClone(runMockForge("A stolen painting during a Vienna blackout."));
    noInitialClues.clues = noInitialClues.clues.map((clue) => ({ ...clue, startsUnlocked: false }));
    expect(() => validateBlueprintIntegrity(noInitialClues)).toThrow(BlueprintIntegrityError);
  });

  it("rejects unsubmittable puzzle solutions and forged cross-field inconsistencies (#02, #28)", () => {
    const base = runMockForge("A dark and stormy night in Zurich.");

    const alphaLock = structuredClone(base);
    alphaLock.puzzle.kind = "code_lock";
    alphaLock.puzzle.solution = "A7B2";
    expect(() => validateBlueprintIntegrity(alphaLock)).toThrow(BlueprintIntegrityError);

    const fourBitSwitch = structuredClone(base);
    fourBitSwitch.puzzle.kind = "switch_board";
    fourBitSwitch.puzzle.solution = "1010";
    expect(() => validateBlueprintIntegrity(fourBitSwitch)).toThrow(BlueprintIntegrityError);

    const longRedacted = structuredClone(base);
    longRedacted.puzzle.kind = "redacted_doc";
    longRedacted.puzzle.solution = "CARR12";
    longRedacted.puzzle.redactedLines = [
      { id: "l1", text: "Line 1", hiddenStamp: "S1" },
      { id: "l2", text: "Line 2", hiddenStamp: "S2" },
      { id: "l3", text: "Line 3", hiddenStamp: "S3" },
    ];
    expect(() => validateBlueprintIntegrity(longRedacted)).toThrow(BlueprintIntegrityError);

    const lockedHint = structuredClone(base);
    lockedHint.puzzle.hintClueId = lockedHint.puzzle.unlocksClueId;
    expect(() => validateBlueprintIntegrity(lockedHint)).toThrow(BlueprintIntegrityError);

    const threeContradictions = structuredClone(base);
    threeContradictions.hiddenTruth.keyContradictions.push({
      ...threeContradictions.hiddenTruth.keyContradictions[0]!,
      id: "custom_c3_extra",
    });
    expect(() => validateBlueprintIntegrity(threeContradictions)).toThrow(BlueprintIntegrityError);

    const lockedOpeningChoice = structuredClone(base);
    lockedOpeningChoice.openingScene.choices[0] = {
      ...lockedOpeningChoice.openingScene.choices[0]!,
      suggestedClueId: lockedOpeningChoice.puzzle.unlocksClueId,
    };
    expect(() => validateBlueprintIntegrity(lockedOpeningChoice)).toThrow(BlueprintIntegrityError);

    const zeroRedactedLines = structuredClone(base);
    zeroRedactedLines.puzzle.kind = "redacted_doc";
    zeroRedactedLines.puzzle.solution = "C409";
    zeroRedactedLines.puzzle.redactedLines = [];
    expect(() => validateBlueprintIntegrity(zeroRedactedLines)).toThrow(BlueprintIntegrityError);

    const validRedacted = structuredClone(base);
    validRedacted.puzzle.kind = "redacted_doc";
    validRedacted.puzzle.solution = "C409";
    validRedacted.puzzle.redactedLines = [
      { id: "l1", text: "Line 1", hiddenStamp: "C4" },
      { id: "l2", text: "Line 2", hiddenStamp: "09" },
      { id: "l3", text: "Line 3", hiddenStamp: "OK" },
    ];
    expect(validateBlueprintIntegrity(validRedacted).puzzle.solution).toBe("C409");
  });

  it("seals a valid mock blueprint and returns only a public case view", async () => {
    const response = await post(forge, { premise: "A poisoned espresso during a chess tiebreak in Prague." });
    const body = (await response.json()) as {
      ok: boolean;
      caseView: { id: string; premise: string };
      caseToken: string;
    };
    const serialized = JSON.stringify(body);

    expect(response.status).toBe(200);
    expect(body.ok).toBe(true);
    expect(body.caseView.premise).toBe("A poisoned espresso during a chess tiebreak in Prague.");
    expect(body.caseToken).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(serialized).not.toContain("hiddenTruth");
    expect(serialized).not.toContain("secretTruth");
    expect(serialized).not.toContain("culpritId");
    expect(serialized).not.toContain("solution");
    expect(serialized).not.toContain("contradicts");
    expect(unsealBlueprint(body.caseToken, "forge-test-secret").hiddenTruth.culpritId).toBe("suspect_curator");
  });

  it("runs Forge → Turn → Accuse end to end without leaking secrets before verdict", async () => {
    const forgedResponse = await post(forge, { premise: "A missing astronaut aboard an orbital greenhouse." });
    const forged = (await forgedResponse.json()) as {
      caseView: Parameters<typeof createInitialLedgerFromPublicCase>[0];
      caseToken: string;
    };
    const ledger = createInitialLedgerFromPublicCase(forged.caseView, "session_forge", forged.caseToken);

    const turnResponse = await post(turn, {
      caseId: forged.caseView.id,
      caseToken: forged.caseToken,
      ledger,
      action: "Question the curator about the display room.",
      targetSuspectId: "suspect_curator",
    });
    const turnBody = await turnResponse.json();
    expect(turnResponse.status).toBe(200);
    expect(JSON.stringify(turnBody)).not.toContain("hiddenTruth");
    expect(JSON.stringify(turnBody)).not.toContain("secretTruth");
    expect(JSON.stringify(turnBody)).not.toContain("culpritId");

    const blueprint = unsealBlueprint(forged.caseToken, "forge-test-secret");
    const accuseResponse = await post(accuse, {
      caseId: forged.caseView.id,
      caseToken: forged.caseToken,
      ledger,
      suspectId: blueprint.hiddenTruth.culpritId,
      clueIds: ["custom_clue_timestamp"],
      motive: "To conceal the provenance sale.",
    });
    const accuseBody = (await accuseResponse.json()) as {
      verdict: { correctCulprit: boolean; hiddenTruth: { culpritId: string } };
    };
    expect(accuseResponse.status).toBe(200);
    expect(accuseBody.verdict.correctCulprit).toBe(true);
    expect(accuseBody.verdict.hiddenTruth.culpritId).toBe(blueprint.hiddenTruth.culpritId);
  });
});
