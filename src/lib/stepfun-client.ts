import { z } from "zod";
import { getRuntimeConfig, type RuntimeConfig } from "./config";
import type { ChatMessage } from "./stepfun-prompts";

const REQUEST_TIMEOUT_MS = 35_000;

export interface Step5Usage {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
}

export interface Step5StructuredResult<T> {
  data: T;
  repaired: boolean;
  usage: Step5Usage;
  latencyMs: number;
}

export interface CallStep5StructuredOptions<T> {
  schema: z.ZodType<T>;
  jsonSchemaName: string;
  jsonSchema: Record<string, unknown>;
  messages: ChatMessage[];
  temperature: number;
  fetchImpl?: typeof fetch;
  config?: RuntimeConfig;
}

export class Step5SchemaError extends Error {
  readonly code = "SCHEMA_FAILURE";
  readonly retryable = true;

  constructor(message = "Step 5 returned data that did not match the required schema") {
    super(message);
    this.name = "Step5SchemaError";
  }
}

export class Step5UpstreamError extends Error {
  readonly code = "UPSTREAM_UNAVAILABLE";
  readonly retryable = true;
  readonly status: number | undefined;

  constructor(message = "Step 5 is unavailable", status?: number) {
    super(message);
    this.name = "Step5UpstreamError";
    this.status = status;
  }
}

type ResponseFormat =
  | { type: "json_schema"; json_schema: { name: string; strict: true; schema: Record<string, unknown> } }
  | { type: "json_object" };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isUnsupportedJsonSchemaError(status: number, body: string): boolean {
  return (
    status === 400 &&
    /response_format|json_schema|json object|structured output|unsupported.*format/i.test(body)
  );
}

function extractContent(payload: unknown): string {
  if (!isRecord(payload) || !Array.isArray(payload.choices) || !isRecord(payload.choices[0])) {
    throw new Step5SchemaError("Step 5 response did not contain a choice");
  }
  const message = payload.choices[0].message;
  if (!isRecord(message) || typeof message.content !== "string") {
    throw new Step5SchemaError("Step 5 response did not contain textual message content");
  }
  return message.content;
}

function tryExtractContent(payload: unknown): string | undefined {
  try {
    return extractContent(payload);
  } catch {
    return undefined;
  }
}

function extractUsage(payload: unknown): Step5Usage {
  if (!isRecord(payload) || !isRecord(payload.usage)) {
    return { promptTokens: 0, completionTokens: 0, totalTokens: 0 };
  }
  const asNumber = (value: unknown) => (typeof value === "number" && Number.isFinite(value) ? value : 0);
  return {
    promptTokens: asNumber(payload.usage.prompt_tokens),
    completionTokens: asNumber(payload.usage.completion_tokens),
    totalTokens: asNumber(payload.usage.total_tokens),
  };
}

function parseRawJson(content: string): unknown {
  const trimmed = content.trim();
  if (!trimmed) {
    throw new Error("Response was empty");
  }
  if (trimmed.startsWith("```")) {
    throw new Error("Response must be raw JSON; markdown fences are not allowed");
  }
  return JSON.parse(trimmed) as unknown;
}

function formatZodError(error: z.ZodError): string {
  return error.issues
    .map((issue) => `${issue.path.length > 0 ? issue.path.join(".") : "$"}: ${issue.message}`)
    .join("; ");
}

export async function callStep5Structured<T>(
  options: CallStep5StructuredOptions<T>,
): Promise<Step5StructuredResult<T>> {
  const config = options.config ?? getRuntimeConfig();
  if (!config.apiKey) {
    throw new Step5UpstreamError("STEPFUN_API_KEY is not configured", 503);
  }

  const fetchImpl = options.fetchImpl ?? fetch;
  const startedAt = performance.now();
  let messages: ChatMessage[] = [...options.messages];
  let responseFormat: ResponseFormat = {
    type: "json_schema",
    json_schema: {
      name: options.jsonSchemaName,
      strict: true,
      schema: options.jsonSchema,
    },
  };
  let formatFallbackUsed = false;
  let repairUsed = false;
  let repaired = false;
  while (true) {
    let response: Response;
    try {
      response = await fetchImpl(`${config.baseUrl}/chat/completions`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${config.apiKey}`,
        },
        body: JSON.stringify({
          model: config.model,
          messages,
          temperature: options.temperature,
          response_format: responseFormat,
        }),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch {
      throw new Step5UpstreamError("Step 5 request failed or timed out");
    }

    let responseText: string;
    try {
      responseText = await response.text();
    } catch {
      throw new Step5UpstreamError("Step 5 returned an unreadable response");
    }
    let payload: unknown;
    let envelopeParseError: unknown;
    try {
      payload = JSON.parse(responseText) as unknown;
    } catch (error) {
      envelopeParseError = error;
    }

    if (!response.ok) {
      if (!formatFallbackUsed && isUnsupportedJsonSchemaError(response.status, responseText)) {
        formatFallbackUsed = true;
        repaired = true;
        responseFormat = { type: "json_object" };
        messages = [
          ...messages,
          {
            role: "user",
            content: `The endpoint rejected json_schema. Return only a raw JSON object matching this JSON Schema:\n${JSON.stringify(options.jsonSchema)}`,
          },
        ];
        continue;
      }
      throw new Step5UpstreamError(`Step 5 request failed with HTTP ${response.status}`, response.status);
    }

    try {
      if (envelopeParseError) {
        throw new Error("Step 5 returned a non-JSON envelope");
      }
      const content = extractContent(payload);
      const parsed = parseRawJson(content);
      const validated = options.schema.safeParse(parsed);
      if (!validated.success) {
        throw validated.error;
      }

      return {
        data: validated.data,
        repaired,
        usage: extractUsage(payload),
        latencyMs: Math.max(0, Math.round(performance.now() - startedAt)),
      };
    } catch (error) {
      if (repairUsed) {
        if (error instanceof z.ZodError) {
          throw new Step5SchemaError(`Step 5 schema repair failed: ${formatZodError(error)}`);
        }
        throw new Step5SchemaError(
          error instanceof Error ? error.message : "Step 5 JSON repair failed",
        );
      }

      repairUsed = true;
      repaired = true;
      const detail =
        error instanceof z.ZodError
          ? formatZodError(error)
          : error instanceof Error
            ? error.message
            : "Unknown validation error";
      const invalidContent = envelopeParseError ? "" : (tryExtractContent(payload) ?? "");
      messages = [
        ...messages,
        ...(invalidContent ? [{ role: "assistant" as const, content: invalidContent }] : []),
        {
          role: "user",
          content: `Your previous response failed validation: ${detail}. Return only corrected raw JSON matching the schema. Do not use markdown fences.`,
        },
      ];
    }
  }
}
