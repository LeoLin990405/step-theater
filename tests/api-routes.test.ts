import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET as getCase } from "../src/app/api/cases/[id]/route";
import { POST as caseFromToken } from "../src/app/api/cases/from-token/route";
import { GET as getCases } from "../src/app/api/cases/route";
import {
  POST as accuse,
  maxDuration as accuseMaxDuration,
} from "../src/app/api/director/accuse/route";
import {
  POST as turn,
  maxDuration as turnMaxDuration,
} from "../src/app/api/director/turn/route";
import { POST as forge, maxDuration as forgeMaxDuration } from "../src/app/api/forge/route";
import { GET as health } from "../src/app/api/health/route";
import { POST as solvePuzzle } from "../src/app/api/puzzle/solve/route";
import { getFlagshipCase } from "../src/cases";
import { runMockAccusation, runMockForge } from "../src/lib/mock-director";
import { sealBlueprint } from "../src/lib/sealed-token";
import { createInitialLedger } from "../src/lib/schema";

function post(handler: (request: Request) => Promise<Response>, body: unknown): Promise<Response> {
  return handler(
    new Request("http://localhost/api/test", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    }),
  );
}

function baseLedger() {
  return createInitialLedger(getFlagshipCase("last-signal-deck-4"), "session_api");
}

describe("Step Theater API routes", () => {
  beforeEach(() => {
    vi.stubEnv("STEP_THEATER_ALLOW_MOCK", "1");
    vi.stubEnv("STEPFUN_API_KEY", "");
    vi.stubEnv("STEPFUN_BASE_URL", "https://api.stepfun.test/v1");
    vi.stubEnv("STEPFUN_MODEL", "step-5");
    vi.stubEnv("STEP_THEATER_SECRET", "api-test-secret");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("allows live Step 5 routes enough serverless time to finish", () => {
    expect(turnMaxDuration).toBeGreaterThanOrEqual(60);
    expect(accuseMaxDuration).toBeGreaterThanOrEqual(60);
    expect(forgeMaxDuration).toBeGreaterThanOrEqual(60);
  });

  it("reports health, mock mode, and configured state without leaking credentials", async () => {
    const response = await health();
    const body = (await response.json()) as Record<string, unknown>;

    expect(response.status).toBe(200);
    expect(body).toEqual({
      ok: true,
      mode: "mock",
      model: "step-5",
      baseUrlHost: "api.stepfun.test",
      configured: false,
    });
    expect(JSON.stringify(body)).not.toContain("test-key");

    vi.stubEnv("STEPFUN_API_KEY", "test-key");
    const configured = (await (await health()).json()) as Record<string, unknown>;
    expect(configured.configured).toBe(true);
    expect(JSON.stringify(configured)).not.toContain("test-key");
  });

  it("lists cases and returns a secret-free public case view", async () => {
    const listResponse = await getCases();
    const listBody = (await listResponse.json()) as { cases: Array<Record<string, unknown>> };
    expect(listResponse.status).toBe(200);
    expect(listBody.cases).toHaveLength(3);
    expect(JSON.stringify(listBody)).not.toContain("hiddenTruth");
    expect(JSON.stringify(listBody)).not.toContain("secretTruth");

    const response = await getCase(
      new Request("http://localhost/api/cases/last-signal-deck-4"),
      { params: Promise.resolve({ id: "last-signal-deck-4" }) },
    );
    const body = (await response.json()) as { caseView: Record<string, unknown> };
    const serialized = JSON.stringify(body);
    expect(response.status).toBe(200);
    expect(serialized).not.toContain("hiddenTruth");
    expect(serialized).not.toContain("secretTruth");
    expect(serialized).not.toContain("culpritId");
    expect(serialized).not.toContain("solution");
    expect(serialized).not.toContain("contradicts");
    expect(serialized).not.toContain(getFlagshipCase("last-signal-deck-4").clues[2]?.summary);
  });

  it("rejects empty and overlong actions before calling the director", async () => {
    const empty = await post(turn, { caseId: "last-signal-deck-4", ledger: baseLedger(), action: " " });
    const long = await post(turn, {
      caseId: "last-signal-deck-4",
      ledger: baseLedger(),
      action: "x".repeat(501),
    });

    expect(empty.status).toBe(400);
    expect(long.status).toBe(400);
  });

  it("rejects tampered case tokens with a typed 400 response", async () => {
    const ledger = { ...baseLedger(), caseId: "custom-noir-commission", caseToken: "tampered" };
    const response = await post(turn, {
      caseId: "custom-noir-commission",
      caseToken: "tampered",
      ledger,
      action: "Continue the investigation",
    });
    const body = (await response.json()) as Record<string, unknown>;

    expect(response.status).toBe(400);
    expect(body).toMatchObject({ ok: false, code: "INVALID_CASE_TOKEN" });
    expect(JSON.stringify(body)).not.toContain("stack");
  });

  it("rejects turns after verdict or at the turn limit", async () => {
    const blueprint = getFlagshipCase("last-signal-deck-4");
    const verdictLedger = baseLedger();
    verdictLedger.verdict = runMockAccusation(blueprint, verdictLedger, {
      suspectId: "suspect_voss",
      clueIds: ["clue_burnt_relay"],
      motive: "Hide the audit.",
    });
    const afterVerdict = await post(turn, {
      caseId: blueprint.id,
      ledger: verdictLedger,
      action: "One more question",
    });
    const maxedLedger = { ...baseLedger(), turn: blueprint.maxTurns };
    const afterLimit = await post(turn, {
      caseId: blueprint.id,
      ledger: maxedLedger,
      action: "One more question",
    });

    expect(afterVerdict.status).toBe(409);
    expect(afterLimit.status).toBe(409);
  });

  it("runs a deterministic mock turn and returns only sanitized state", async () => {
    const response = await post(turn, {
      caseId: "last-signal-deck-4",
      ledger: baseLedger(),
      action: "Present the burnt relay slip to Voss",
      targetSuspectId: "suspect_voss",
      presentedClueId: "clue_burnt_relay",
    });
    const body = (await response.json()) as {
      ok: boolean;
      beat: { contradictionVerified?: { contradictionId: string } };
      nextLedger: { verifiedContradictionIds: string[] };
      meta: {
        engine: string;
        model: string;
        violations: string[];
        usage: {
          promptTokens: number;
          completionTokens: number;
          totalTokens: number;
          cachedTokens: number;
          reasoningTokens: number;
        };
      };
      clues: Array<{ id: string; title: string; summary: string; location: string }>;
    };
    const serialized = JSON.stringify(body);

    expect(response.status).toBe(200);
    expect(body.ok).toBe(true);
    expect(body.meta.engine).toBe("mock");
    expect(body.meta.model).toBe("step-5");
    expect(body.meta.usage).toEqual({
      promptTokens: 0,
      completionTokens: 0,
      totalTokens: 0,
      cachedTokens: 0,
      reasoningTokens: 0,
    });
    expect(body.beat.contradictionVerified?.contradictionId).toBe("c1_voss_lift");
    expect(body.nextLedger.verifiedContradictionIds).toEqual(["c1_voss_lift"]);
    expect(body.clues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: "clue_ballast_log",
          title: "Rewritten Ballast Log",
          summary: expect.any(String),
          location: "Engine room chart table",
        }),
      ]),
    );
    expect(body.clues.map((clue) => clue.id)).not.toContain("clue_micro_shear");
    expect(serialized).not.toContain("hiddenTruth");
    expect(serialized).not.toContain("secretTruth");
    expect(serialized).not.toContain("culpritId");
    expect(serialized).not.toContain("contradicts");
  });

  it("returns live Step 5 token usage without exposing credentials or truth", async () => {
    vi.stubEnv("STEP_THEATER_ALLOW_MOCK", "0");
    vi.stubEnv("STEPFUN_API_KEY", "test-key");
    const blueprint = getFlagshipCase("last-signal-deck-4");
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) =>
      new Response(
        JSON.stringify({
          choices: [{ message: { content: JSON.stringify(blueprint.openingScene) } }],
          usage: {
            prompt_tokens: 321,
            completion_tokens: 54,
            total_tokens: 375,
            prompt_tokens_details: { cached_tokens: 300 },
            completion_tokens_details: { reasoning_tokens: 9 },
          },
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    const response = await post(turn, {
      caseId: blueprint.id,
      ledger: baseLedger(),
      action: "Continue the investigation",
    });
    const body = (await response.json()) as {
      meta: {
        engine: string;
        model: string;
        repaired: boolean;
        usage: {
          promptTokens: number;
          completionTokens: number;
          totalTokens: number;
          cachedTokens: number;
          reasoningTokens: number;
        };
      };
    };
    const serialized = JSON.stringify(body);

    expect(response.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(body.meta).toMatchObject({
      engine: "step5",
      model: "step-5",
      repaired: false,
      usage: {
        promptTokens: 321,
        completionTokens: 54,
        totalTokens: 375,
        cachedTokens: 300,
        reasoningTokens: 9,
      },
    });
    const requestBody = JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body)) as {
      reasoning_effort?: string;
    };
    expect(requestBody.reasoning_effort).toBe("low");
    expect(serialized).not.toContain("test-key");
    expect(serialized).not.toContain("hiddenTruth");
    expect(serialized).not.toContain("secretTruth");
    expect(serialized).not.toContain("culpritId");
  });

  it("uses low reasoning effort and route-specific timeouts for every live Step 5 call", async () => {
    vi.stubEnv("STEP_THEATER_ALLOW_MOCK", "0");
    vi.stubEnv("STEPFUN_API_KEY", "test-key");
    const blueprint = getFlagshipCase("last-signal-deck-4");
    const payloads = [
      { choices: [{ message: { content: JSON.stringify(blueprint.openingScene) } }] },
      { choices: [{ message: { content: JSON.stringify({ explanation: "The curtain falls." }) } }] },
      { choices: [{ message: { content: JSON.stringify(runMockForge("A Prague chess mystery.")) } }] },
    ];
    let responseIndex = 0;
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) =>
      new Response(JSON.stringify(payloads[responseIndex++]), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const timeoutSpy = vi.spyOn(AbortSignal, "timeout");

    try {
      const turnResponse = await post(turn, {
        caseId: blueprint.id,
        ledger: baseLedger(),
        action: "Continue the investigation",
      });
      const accuseResponse = await post(accuse, {
        caseId: blueprint.id,
        ledger: baseLedger(),
        suspectId: blueprint.hiddenTruth.culpritId,
        clueIds: [],
        motive: "Test the routing contract.",
      });
      const forgeResponse = await post(forge, { premise: "A Prague chess mystery." });

      expect([turnResponse.status, accuseResponse.status, forgeResponse.status]).toEqual([200, 200, 200]);
      expect(timeoutSpy.mock.calls.map(([timeout]) => timeout)).toEqual([45_000, 45_000, 32_000]);
      const requestBodies = fetchMock.mock.calls.map(([, init]) =>
        JSON.parse(String(init?.body)) as { reasoning_effort?: string },
      );
      expect(requestBodies.map((body) => body.reasoning_effort)).toEqual(["low", "low", "low"]);
    } finally {
      timeoutSpy.mockRestore();
    }
  });

  it("returns backward-compatible Forge metadata after one live attempt", async () => {
    vi.stubEnv("STEP_THEATER_ALLOW_MOCK", "0");
    vi.stubEnv("STEPFUN_API_KEY", "test-key");
    const blueprint = runMockForge("A Prague chess mystery.");
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          choices: [{ message: { content: JSON.stringify(blueprint) } }],
          usage: {
            prompt_tokens: 1000,
            completion_tokens: 700,
            total_tokens: 1700,
            prompt_tokens_details: { cached_tokens: 500 },
            completion_tokens_details: { reasoning_tokens: 80 },
          },
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    const response = await post(forge, { premise: "A Prague chess mystery." });
    const body = (await response.json()) as {
      ok: boolean;
      caseView: { id: string };
      caseToken: string;
      meta: {
        latencyMs: number;
        attempts: number;
        retriedAfterTimeout: boolean;
        repaired: boolean;
        usage: { promptTokens: number; cachedTokens: number; reasoningTokens: number };
      };
    };

    expect(response.status).toBe(200);
    expect(body).toMatchObject({
      ok: true,
      caseView: { id: blueprint.id },
      caseToken: expect.any(String),
      meta: {
        latencyMs: expect.any(Number),
        attempts: 1,
        retriedAfterTimeout: false,
        repaired: false,
        usage: { promptTokens: 1000, cachedTokens: 500, reasoningTokens: 80 },
      },
    });
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(JSON.stringify(body)).not.toContain("test-key");
    expect(JSON.stringify(body)).not.toContain("hiddenTruth");
  });

  it("automatically hedges a live Forge timeout within the 57-second budget", async () => {
    vi.stubEnv("STEP_THEATER_ALLOW_MOCK", "0");
    vi.stubEnv("STEPFUN_API_KEY", "test-key");
    const blueprint = runMockForge("A Prague chess mystery.");
    const fetchMock = vi.fn<typeof fetch>()
      .mockRejectedValueOnce(new DOMException("timed out", "TimeoutError"))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ choices: [{ message: { content: JSON.stringify(blueprint) } }] }),
          { status: 200, headers: { "content-type": "application/json" } },
        ),
      );
    vi.stubGlobal("fetch", fetchMock);
    const timeoutSpy = vi.spyOn(AbortSignal, "timeout");

    try {
      const response = await post(forge, { premise: "A Prague chess mystery." });
      const body = (await response.json()) as {
        ok: boolean;
        meta: { attempts: number; retriedAfterTimeout: boolean; repaired: boolean };
      };

      expect(response.status).toBe(200);
      expect(body.meta).toMatchObject({ attempts: 2, retriedAfterTimeout: true, repaired: false });
      expect(timeoutSpy.mock.calls.map(([timeout]) => timeout)).toEqual([32_000, 25_000]);
      expect(fetchMock).toHaveBeenCalledTimes(2);
    } finally {
      timeoutSpy.mockRestore();
    }
  });

  it("does not retry a live Forge HTTP 500", async () => {
    vi.stubEnv("STEP_THEATER_ALLOW_MOCK", "0");
    vi.stubEnv("STEPFUN_API_KEY", "test-key");
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ error: { message: "server failure" } }), { status: 500 }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const response = await post(forge, { premise: "A Prague chess mystery." });

    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({ ok: false, code: "UPSTREAM_UNAVAILABLE" });
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it("returns a typed timeout error after the bounded second Forge attempt", async () => {
    vi.stubEnv("STEP_THEATER_ALLOW_MOCK", "0");
    vi.stubEnv("STEPFUN_API_KEY", "test-key");
    const fetchMock = vi.fn<typeof fetch>().mockRejectedValue(
      new DOMException("timed out", "TimeoutError"),
    );
    vi.stubGlobal("fetch", fetchMock);

    const response = await post(forge, { premise: "A Prague chess mystery." });

    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({ ok: false, code: "UPSTREAM_TIMEOUT", retryable: true });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("verifies puzzle answers exactly and never leaks the solution", async () => {
    const correct = await post(solvePuzzle, {
      caseId: "last-signal-deck-4",
      ledger: baseLedger(),
      attempt: "0214",
    });
    const correctBody = (await correct.json()) as {
      solved: boolean;
      unlockedClue?: { id: string };
    };
    expect(correct.status).toBe(200);
    expect(correctBody.solved).toBe(true);
    expect(correctBody.unlockedClue?.id).toBe("clue_micro_shear");
    expect(JSON.stringify(correctBody)).not.toContain('"solution"');

    const wrong = await post(solvePuzzle, {
      caseId: "last-signal-deck-4",
      ledger: baseLedger(),
      attempt: "9999",
    });
    const wrongBody = await wrong.text();
    expect(wrong.status).toBe(200);
    expect(wrongBody).toContain('"solved":false');
    expect(wrongBody).not.toContain("0214");
  });

  it("solves the Orient Sleeper manifest server-side without leaking the code", async () => {
    const blueprint = getFlagshipCase("midnight-sleeper");
    const ledger = createInitialLedger(blueprint, "session_orient_api");
    const correct = await post(solvePuzzle, {
      caseId: blueprint.id,
      ledger,
      attempt: blueprint.puzzle.solution,
    });
    const correctBody = (await correct.json()) as {
      solved: boolean;
      unlockedClue?: { id: string };
    };

    expect(correct.status).toBe(200);
    expect(correctBody.solved).toBe(true);
    expect(correctBody.unlockedClue?.id).toBe(blueprint.puzzle.unlocksClueId);
    expect(JSON.stringify(correctBody)).not.toContain('"solution"');
    expect(JSON.stringify(correctBody)).not.toContain(blueprint.puzzle.solution);

    const wrong = await post(solvePuzzle, {
      caseId: blueprint.id,
      ledger,
      attempt: "0000",
    });
    expect(wrong.status).toBe(200);
    expect(await wrong.json()).toMatchObject({ ok: true, solved: false });
  });

  it("loads a shared forged case from a sealed token without leaking secrets", async () => {
    const blueprint = runMockForge("A stolen chess clock during a snowbound train journey.");
    const caseToken = sealBlueprint(blueprint);
    const response = await post(caseFromToken, { caseToken });
    const body = (await response.json()) as { ok: boolean; caseView: Record<string, unknown> };
    const serialized = JSON.stringify(body);

    expect(response.status).toBe(200);
    expect(body.ok).toBe(true);
    expect(body.caseView.id).toBe(blueprint.id);
    expect(serialized).not.toContain("hiddenTruth");
    expect(serialized).not.toContain("secretTruth");
    expect(serialized).not.toContain("culpritId");
    expect(serialized).not.toContain('"solution"');
    expect(serialized).not.toContain("contradicts");
  });

  it("rejects tampered shared case tokens with a typed 400 response", async () => {
    const caseToken = sealBlueprint(runMockForge("A missing violin during an alpine sleeper journey."));
    const bytes = Buffer.from(caseToken, "base64url");
    bytes[bytes.length - 1] ^= 0xff;
    const response = await post(caseFromToken, { caseToken: bytes.toString("base64url") });
    const body = (await response.json()) as Record<string, unknown>;

    expect(response.status).toBe(400);
    expect(body).toMatchObject({ ok: false, code: "INVALID_CASE_TOKEN" });
  });

  it("grades correct and wrong accusations and reveals truth only in the verdict", async () => {
    const correct = await post(accuse, {
      caseId: "last-signal-deck-4",
      ledger: baseLedger(),
      suspectId: "suspect_voss",
      clueIds: ["clue_burnt_relay"],
      motive: "He cut the cable to hide the audit.",
    });
    const correctBody = (await correct.json()) as {
      verdict: { outcome: string; correctCulprit: boolean; hiddenTruth: { culpritId: string } };
    };
    expect(correct.status).toBe(200);
    expect(correctBody.verdict).toMatchObject({
      outcome: "solved",
      correctCulprit: true,
      hiddenTruth: { culpritId: "suspect_voss" },
    });

    const wrong = await post(accuse, {
      caseId: "last-signal-deck-4",
      ledger: baseLedger(),
      suspectId: "suspect_lind",
      clueIds: [],
      motive: "She hid a tape.",
    });
    const wrongBody = (await wrong.json()) as { verdict: { outcome: string } };
    expect(wrong.status).toBe(200);
    expect(wrongBody.verdict.outcome).toBe("cold_case");
  });

  it("returns 503 when live mode has no API key", async () => {
    vi.stubEnv("STEP_THEATER_ALLOW_MOCK", "0");
    const response = await post(turn, {
      caseId: "last-signal-deck-4",
      ledger: baseLedger(),
      action: "Continue",
    });

    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({ ok: false, code: "UPSTREAM_UNAVAILABLE" });
  });
});
