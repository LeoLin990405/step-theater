import { describe, expect, it, vi } from "vitest";
import {
  STAGE_BEAT_JSON_SCHEMA,
  StageBeatSchema,
  type StageBeat,
} from "../src/lib/schema";
import { getRuntimeConfig } from "../src/lib/config";
import {
  Step5SchemaError,
  Step5UpstreamError,
  callStep5Structured,
} from "../src/lib/stepfun-client";

const validBeat: StageBeat = {
  mood: "tension",
  locationLabel: "Deck 4 service lift",
  stageDirection: "The lift motor cools in the dark.",
  speakerId: "suspect_voss",
  speakerName: "Henrik Voss",
  dialogue: "I told you, I never left the engine room.",
  unlockedClueIds: [],
  puzzleTriggered: false,
  composureDeltas: [{ suspectId: "suspect_voss", delta: -10 }],
  choices: [
    { id: "ask_lind", label: "Question Dr. Lind", targetSuspectId: "suspect_lind" },
    { id: "ask_ruiz", label: "Question Ruiz", targetSuspectId: "suspect_ruiz" },
  ],
};

function completion(
  content: string,
  usage: Record<string, unknown> = {
    prompt_tokens: 120,
    completion_tokens: 80,
    total_tokens: 200,
    prompt_tokens_details: { cached_tokens: 96 },
    completion_tokens_details: { reasoning_tokens: 7 },
  },
): Response {
  return new Response(
    JSON.stringify({
      choices: [{ message: { content } }],
      usage,
    }),
    { status: 200, headers: { "content-type": "application/json" } },
  );
}

function options(fetchImpl: typeof fetch) {
  return {
    schema: StageBeatSchema,
    jsonSchemaName: "stage_beat",
    jsonSchema: STAGE_BEAT_JSON_SCHEMA,
    messages: [{ role: "user" as const, content: "Direct the next turn." }],
    temperature: 0.4,
    fetchImpl,
    config: {
      apiKey: "test-key",
      baseUrl: "https://api.stepfun.test/v1",
      model: "step-5",
      secret: undefined,
      allowMock: false,
      mode: "live" as const,
    },
  };
}

describe("Step 5 structured-output client", () => {
  it("accepts a valid first-pass json_schema response without repair", async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(completion(JSON.stringify(validBeat)));
    const result = await callStep5Structured(options(fetchImpl));

    expect(result.data).toEqual(validBeat);
    expect(result.repaired).toBe(false);
    expect(result.usage).toEqual({
      promptTokens: 120,
      completionTokens: 80,
      totalTokens: 200,
      cachedTokens: 96,
      reasoningTokens: 7,
    });
    expect(fetchImpl).toHaveBeenCalledTimes(1);

    const init = fetchImpl.mock.calls[0]?.[1];
    const body = JSON.parse(String(init?.body)) as {
      response_format: { type: string; json_schema?: { strict?: boolean } };
    };
    expect(body.response_format.type).toBe("json_schema");
    expect(body.response_format.json_schema?.strict).toBe(true);
  });

  it("sends reasoning effort and accepts a per-call timeout with a 45s default", async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockImplementation(async () => completion(JSON.stringify(validBeat)));
    const timeoutSpy = vi.spyOn(AbortSignal, "timeout");
    try {
      await callStep5Structured({
        ...options(fetchImpl),
        reasoningEffort: "high",
        timeoutMs: 12_345,
      });
      const body = JSON.parse(String(fetchImpl.mock.calls[0]?.[1]?.body)) as {
        reasoning_effort?: string;
      };
      expect(body.reasoning_effort).toBe("high");
      expect(timeoutSpy).toHaveBeenCalledWith(12_345);

      await callStep5Structured(options(fetchImpl));
      expect(timeoutSpy).toHaveBeenCalledWith(45_000);
    } finally {
      timeoutSpy.mockRestore();
    }
  });

  it("extracts cached and reasoning tokens from nested or legacy usage fields", async () => {
    const nested = vi.fn<typeof fetch>().mockResolvedValue(completion(JSON.stringify(validBeat)));
    await expect(callStep5Structured(options(nested))).resolves.toMatchObject({
      usage: { cachedTokens: 96, reasoningTokens: 7 },
    });

    const legacy = vi.fn<typeof fetch>().mockResolvedValue(
      completion(JSON.stringify(validBeat), {
        prompt_tokens: 10,
        completion_tokens: 5,
        total_tokens: 15,
        cached_tokens: 4,
      }),
    );
    await expect(callStep5Structured(options(legacy))).resolves.toMatchObject({
      usage: { cachedTokens: 4, reasoningTokens: 0 },
    });
  });

  it("reads a validated reasoning-effort environment override", () => {
    expect(
      getRuntimeConfig({ STEPFUN_REASONING_EFFORT: "medium" }).reasoningEffort,
    ).toBe("medium");
    expect(getRuntimeConfig({ STEPFUN_REASONING_EFFORT: "invalid" }).reasoningEffort).toBeUndefined();
  });

  it("repairs markdown-fenced JSON exactly once", async () => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(completion(`\`\`\`json\n${JSON.stringify(validBeat)}\n\`\`\``))
      .mockResolvedValueOnce(completion(JSON.stringify(validBeat)));
    const result = await callStep5Structured(options(fetchImpl));

    expect(result.repaired).toBe(true);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    const secondBody = JSON.parse(String(fetchImpl.mock.calls[1]?.[1]?.body)) as {
      messages: Array<{ content: string }>;
    };
    expect(secondBody.messages.at(-1)?.content).toContain("raw JSON");
  });

  it("includes the exact Zod path in a schema repair retry", async () => {
    const invalid = { ...validBeat, dialogue: 123 };
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(completion(JSON.stringify(invalid)))
      .mockResolvedValueOnce(completion(JSON.stringify(validBeat)));
    const result = await callStep5Structured(options(fetchImpl));

    expect(result.repaired).toBe(true);
    const secondBody = JSON.parse(String(fetchImpl.mock.calls[1]?.[1]?.body)) as {
      messages: Array<{ content: string }>;
    };
    expect(secondBody.messages.at(-1)?.content).toContain("dialogue");
  });

  it("repairs a non-textual choice instead of escaping the retry loop", async () => {
    const invalidEnvelope = new Response(
      JSON.stringify({ choices: [{ message: { content: 123 } }] }),
      { status: 200, headers: { "content-type": "application/json" } },
    );
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(invalidEnvelope)
      .mockResolvedValueOnce(completion(JSON.stringify(validBeat)));
    const result = await callStep5Structured(options(fetchImpl));

    expect(result.repaired).toBe(true);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it("falls back once to json_object when json_schema is rejected", async () => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ error: { message: "response_format json_schema is unsupported" } }),
          { status: 400, headers: { "content-type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(completion(JSON.stringify(validBeat)));
    const result = await callStep5Structured(options(fetchImpl));

    expect(result.repaired).toBe(true);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    const secondBody = JSON.parse(String(fetchImpl.mock.calls[1]?.[1]?.body)) as {
      response_format: { type: string };
      messages: Array<{ content: string }>;
    };
    expect(secondBody.response_format.type).toBe("json_object");
    expect(secondBody.messages.at(-1)?.content).toContain("JSON Schema");
  });

  it("returns a typed schema error after a double failure", async () => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockImplementation(() => Promise.resolve(completion("not json")));

    await expect(callStep5Structured(options(fetchImpl))).rejects.toBeInstanceOf(Step5SchemaError);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it("distinguishes timeout diagnostics without leaking upstream details", async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockRejectedValue(
      new DOMException("test-key must never appear in diagnostics", "TimeoutError"),
    );

    const error = await callStep5Structured({ ...options(fetchImpl), timeoutMs: 45_000 }).catch(
      (caught: unknown) => caught,
    );

    expect(error).toMatchObject({
      name: "Step5UpstreamError",
      code: "UPSTREAM_TIMEOUT",
      kind: "timeout",
      retryable: true,
    });
    expect((error as Error).message).toMatch(/timed out after \d+ ms/);
    expect((error as Error).message).not.toContain("test-key");
  });

  it("distinguishes network failures without leaking upstream details", async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockRejectedValue(
      new TypeError("socket reset for test-key"),
    );

    const error = await callStep5Structured(options(fetchImpl)).catch((caught: unknown) => caught);

    expect(error).toMatchObject({
      name: "Step5UpstreamError",
      code: "UPSTREAM_NETWORK",
      kind: "network",
      retryable: true,
    });
    expect((error as Error).message).toMatch(/network request failed after \d+ ms/);
    expect((error as Error).message).not.toContain("test-key");
  });

  it("returns a typed retryable upstream error for rate limits", async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ error: { message: "rate limited test-key" } }), {
        status: 429,
        headers: { "content-type": "application/json" },
      }),
    );

    const error = await callStep5Structured(options(fetchImpl)).catch((caught: unknown) => caught);

    expect(error).toMatchObject({
      name: "Step5UpstreamError",
      code: "UPSTREAM_UNAVAILABLE",
      kind: "http",
      status: 429,
      retryable: true,
    });
    expect((error as Error).message).toContain("HTTP 429");
    expect((error as Error).message).not.toContain("test-key");
    expect(Step5UpstreamError).toBeDefined();
  });

  it("accumulates token usage across schema-repair retries (#27)", async () => {
    const invalid = { ...validBeat, dialogue: 123 };
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        completion(JSON.stringify(invalid), {
          prompt_tokens: 20,
          completion_tokens: 3,
          total_tokens: 23,
          prompt_tokens_details: { cached_tokens: 16 },
          completion_tokens_details: { reasoning_tokens: 2 },
        }),
      )
      .mockResolvedValueOnce(
        completion(JSON.stringify(validBeat), {
          prompt_tokens: 20,
          completion_tokens: 3,
          total_tokens: 23,
          prompt_tokens_details: { cached_tokens: 0 },
          completion_tokens_details: { reasoning_tokens: 1 },
        }),
      );

    const result = await callStep5Structured(options(fetchImpl));
    expect(result.repaired).toBe(true);
    expect(result.usage).toEqual({
      promptTokens: 40,
      completionTokens: 6,
      totalTokens: 46,
      cachedTokens: 16,
      reasoningTokens: 3,
    });
  });

  it("classifies body-read timeout as UPSTREAM_TIMEOUT rather than network (#04)", async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockImplementation(async (_url, init) => {
      const signal = init?.signal;
      return {
        ok: true,
        status: 200,
        text: () =>
          new Promise<string>((_resolve, reject) => {
            signal?.addEventListener("abort", () => {
              reject(new DOMException("Body read aborted", "AbortError"));
            });
          }),
      } as unknown as Response;
    });

    const error = await callStep5Structured({
      ...options(fetchImpl),
      timeoutMs: 25,
    }).catch((caught: unknown) => caught);

    expect(error).toMatchObject({
      name: "Step5UpstreamError",
      code: "UPSTREAM_TIMEOUT",
      kind: "timeout",
    });
  });

  it("floors fractional timeout budgets and rejects over-deadline responses (#03, #05)", async () => {
    let clock = 1000.4;
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(completion(JSON.stringify(validBeat)));

    // Sub-millisecond remaining budget throws typed UPSTREAM_TIMEOUT instead of RangeError
    const exhausted = await callStep5Structured({
      ...options(fetchImpl),
      timeoutMs: 25_000,
      deadlineAt: 1000.9,
      now: () => clock,
    }).catch((caught: unknown) => caught);
    expect(exhausted).toMatchObject({
      name: "Step5UpstreamError",
      code: "UPSTREAM_TIMEOUT",
      kind: "timeout",
    });
    expect(fetchImpl).not.toHaveBeenCalled();

    // Fractional positive remaining budget works cleanly without RangeError
    const ok = await callStep5Structured({
      ...options(fetchImpl),
      timeoutMs: 24_995.386,
      deadlineAt: 26_000.777,
      now: () => clock,
    });
    expect(ok.data.dialogue).toBe(validBeat.dialogue);

    // Response finishing after deadlineAt is rejected instead of returning late success
    clock = 0;
    const slowClockFetch = vi.fn<typeof fetch>().mockImplementation(async () => {
      clock = 61_000;
      return completion(JSON.stringify(validBeat));
    });
    const late = await callStep5Structured({
      ...options(slowClockFetch),
      timeoutMs: 45_000,
      deadlineAt: 57_000,
      now: () => clock,
    }).catch((caught: unknown) => caught);
    expect(late).toMatchObject({
      name: "Step5UpstreamError",
      code: "UPSTREAM_TIMEOUT",
      kind: "timeout",
    });
  });
});
