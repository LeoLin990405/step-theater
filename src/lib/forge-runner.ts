import {
  FORGE_FIRST_ATTEMPT_TIMEOUT_MS,
  FORGE_HEDGE_TIMEOUT_MS,
  FORGE_TOTAL_BUDGET_MS,
} from "./forge-timing";
import {
  addUsage,
  callStep5Structured,
  Step5UpstreamError,
  type CallStep5StructuredOptions,
  type Step5StructuredResult,
  type Step5Usage,
} from "./stepfun-client";

export interface ForgeCaseWithTimeoutHedgeOptions<T>
  extends Omit<CallStep5StructuredOptions<T>, "timeoutMs"> {
  firstAttemptTimeoutMs?: number;
  hedgeTimeoutMs?: number;
  totalBudgetMs?: number;
  callStep5?: (options: CallStep5StructuredOptions<T>) => Promise<Step5StructuredResult<T>>;
  now?: () => number;
}

export interface ForgeHedgeResult<T> extends Omit<Step5StructuredResult<T>, "latencyMs"> {
  latencyMs: number;
  attempts: 1 | 2;
  retriedAfterTimeout: boolean;
}

export async function forgeCaseWithTimeoutHedge<T>(
  options: ForgeCaseWithTimeoutHedgeOptions<T>,
): Promise<ForgeHedgeResult<T>> {
  const {
    firstAttemptTimeoutMs = FORGE_FIRST_ATTEMPT_TIMEOUT_MS,
    hedgeTimeoutMs = FORGE_HEDGE_TIMEOUT_MS,
    totalBudgetMs = FORGE_TOTAL_BUDGET_MS,
    callStep5 = callStep5Structured,
    now = () => performance.now(),
    ...requestOptions
  } = options;
  const startedAt = now();
  const deadlineAt = startedAt + totalBudgetMs;
  const firstTimeoutMs = Math.floor(Math.min(firstAttemptTimeoutMs, totalBudgetMs));
  if (firstTimeoutMs < 1) {
    throw new Step5UpstreamError("Step 5 request exceeded its total time budget", {
      kind: "timeout",
      code: "UPSTREAM_TIMEOUT",
    });
  }

  const finish = (
    result: Step5StructuredResult<T>,
    attempts: 1 | 2,
    retriedAfterTimeout: boolean,
    carriedUsage?: Step5Usage,
  ) => {
    const usage = carriedUsage ? addUsage(carriedUsage, result.usage) : result.usage;
    if (now() >= deadlineAt) {
      throw new Step5UpstreamError("Step 5 request exceeded its total time budget", {
        kind: "timeout",
        code: "UPSTREAM_TIMEOUT",
        partialUsage: usage,
      });
    }
    return {
      data: result.data,
      latencyMs: Math.max(0, Math.round(now() - startedAt)),
      repaired: result.repaired,
      usage,
      attempts,
      retriedAfterTimeout,
    };
  };

  try {
    const result = await callStep5({
      ...requestOptions,
      timeoutMs: firstTimeoutMs,
      deadlineAt,
      now,
    });
    return finish(result, 1, false);
  } catch (error) {
    if (!(error instanceof Step5UpstreamError) || error.kind !== "timeout") {
      throw error;
    }

    const remainingBudgetMs = Math.floor(totalBudgetMs - Math.max(0, now() - startedAt));
    if (remainingBudgetMs < 1) {
      throw error;
    }

    const result = await callStep5({
      ...requestOptions,
      timeoutMs: Math.floor(Math.min(hedgeTimeoutMs, remainingBudgetMs)),
      deadlineAt,
      now,
    });
    return finish(result, 2, true, error.partialUsage);
  }
}
