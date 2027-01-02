import { z } from "zod";
import { Step5SchemaError, Step5UpstreamError } from "./stepfun-client";

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly retryable: boolean | undefined;

  constructor(code: string, message: string, status: number, retryable?: boolean) {
    super(message);
    this.name = "ApiError";
    this.code = code;
    this.status = status;
    this.retryable = retryable;
  }
}

export function jsonResponse(data: unknown, status = 200): Response {
  return Response.json(data, {
    status,
    headers: { "content-type": "application/json; charset=utf-8" },
  });
}

export function errorResponse(error: ApiError): Response {
  return jsonResponse(
    {
      ok: false,
      code: error.code,
      message: error.message,
      ...(error.retryable === undefined ? {} : { retryable: error.retryable }),
    },
    error.status,
  );
}

export const MAX_JSON_BODY_BYTES = 256 * 1024;

export async function readJson(request: Request): Promise<unknown> {
  const declaredLength = request.headers.get("content-length");
  if (declaredLength !== null) {
    const parsedLength = Number(declaredLength);
    if (Number.isFinite(parsedLength) && parsedLength > MAX_JSON_BODY_BYTES) {
      throw new ApiError(
        "PAYLOAD_TOO_LARGE",
        `Request body exceeds ${MAX_JSON_BODY_BYTES} byte limit`,
        413,
      );
    }
  }

  let raw: string;
  try {
    raw = await request.text();
  } catch {
    throw new ApiError("INVALID_JSON", "Request body could not be read", 400);
  }

  if (Buffer.byteLength(raw, "utf8") > MAX_JSON_BODY_BYTES) {
    throw new ApiError(
      "PAYLOAD_TOO_LARGE",
      `Request body exceeds ${MAX_JSON_BODY_BYTES} byte limit`,
      413,
    );
  }

  try {
    return JSON.parse(raw) as unknown;
  } catch {
    throw new ApiError("INVALID_JSON", "Request body must be valid JSON", 400);
  }
}

export function parseRequest<T>(schema: z.ZodType<T>, value: unknown): T {
  const parsed = schema.safeParse(value);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const path = issue?.path.length ? issue.path.join(".") : "request";
    throw new ApiError("INVALID_REQUEST", `${path}: ${issue?.message ?? "Invalid request"}`, 400);
  }
  return parsed.data;
}

export function handleApiError(error: unknown): Response {
  if (error instanceof ApiError) return errorResponse(error);
  if (error instanceof Step5SchemaError) {
    return errorResponse(new ApiError(error.code, error.message, 422, error.retryable));
  }
  if (error instanceof Step5UpstreamError) {
    return errorResponse(new ApiError(error.code, error.message, 503, error.retryable));
  }
  if (error instanceof z.ZodError) {
    return errorResponse(new ApiError("INVALID_REQUEST", "Request failed schema validation", 400));
  }
  return errorResponse(new ApiError("INTERNAL_ERROR", "The theater encountered an internal error", 500));
}
