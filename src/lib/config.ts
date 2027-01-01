export type RuntimeMode = "live" | "mock";
export type ReasoningEffort = "low" | "medium" | "high";

export interface RuntimeConfig {
  apiKey: string | undefined;
  baseUrl: string;
  model: string;
  reasoningEffort?: ReasoningEffort;
  secret: string | undefined;
  allowMock: boolean;
  mode: RuntimeMode;
}

const DEFAULT_BASE_URL = "https://api.stepfun.ai/v1";
const DEFAULT_MODEL = "step-5";

function normalizeBaseUrl(value: string | undefined): string {
  const baseUrl = value?.trim() || DEFAULT_BASE_URL;
  return baseUrl.replace(/\/+$/, "");
}

export function getRuntimeConfig(
  env: Readonly<Record<string, string | undefined>> = process.env,
): RuntimeConfig {
  const allowMock = env.STEP_THEATER_ALLOW_MOCK === "1";
  const reasoningEffort = env.STEPFUN_REASONING_EFFORT?.trim();

  return {
    apiKey: env.STEPFUN_API_KEY?.trim() || undefined,
    baseUrl: normalizeBaseUrl(env.STEPFUN_BASE_URL),
    model: env.STEPFUN_MODEL?.trim() || DEFAULT_MODEL,
    reasoningEffort:
      reasoningEffort === "low" || reasoningEffort === "medium" || reasoningEffort === "high"
        ? reasoningEffort
        : undefined,
    secret: env.STEP_THEATER_SECRET?.trim() || undefined,
    allowMock,
    mode: allowMock ? "mock" : "live",
  };
}
