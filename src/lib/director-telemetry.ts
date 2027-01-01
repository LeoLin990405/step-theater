import { z } from "zod";

export const TokenUsageSchema = z.object({
  promptTokens: z.number().int().min(0),
  completionTokens: z.number().int().min(0),
  totalTokens: z.number().int().min(0),
  cachedTokens: z.number().int().min(0).optional(),
  reasoningTokens: z.number().int().min(0).optional(),
});

export const TurnTelemetrySchema = z.object({
  turn: z.number().int().min(1).max(50),
  engine: z.enum(["mock", "step5"]),
  model: z.string().trim().min(1).max(120),
  repaired: z.boolean(),
  latencyMs: z.number().finite().min(0),
  violations: z.array(z.string().max(500)).max(100),
  usage: TokenUsageSchema,
});

export type TokenUsage = z.infer<typeof TokenUsageSchema>;
export type TurnTelemetry = z.infer<typeof TurnTelemetrySchema>;

export const DirectorTurnTelemetryEntrySchema = z.object({
  turn: z.number().int().min(1).max(50),
  latencyMs: z.number().finite().min(0),
  promptTokens: z.number().int().min(0),
  cachedTokens: z.number().int().min(0),
  cacheHitRate: z.number().finite().min(0).max(100),
  reasoningTokens: z.number().int().min(0),
  repaired: z.boolean(),
  violations: z.array(z.string().max(500)).max(100),
});

export type DirectorTurnTelemetryEntry = z.infer<typeof DirectorTurnTelemetryEntrySchema>;

export function buildDirectorTurnLogEntry(entry: TurnTelemetry): DirectorTurnTelemetryEntry {
  const cachedTokens = entry.usage.cachedTokens ?? 0;
  const promptTokens = entry.usage.promptTokens;
  return DirectorTurnTelemetryEntrySchema.parse({
    turn: entry.turn,
    latencyMs: entry.latencyMs,
    promptTokens,
    cachedTokens,
    cacheHitRate: promptTokens > 0 ? Math.min(100, (cachedTokens / promptTokens) * 100) : 0,
    reasoningTokens: entry.usage.reasoningTokens ?? 0,
    repaired: entry.repaired,
    violations: [...entry.violations],
  });
}

export function buildDirectorTurnLog(
  telemetry: readonly TurnTelemetry[],
): DirectorTurnTelemetryEntry[] {
  return [...telemetry]
    .sort((left, right) => left.turn - right.turn)
    .map(buildDirectorTurnLogEntry);
}

export interface NormalizedTokenUsage {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  cachedTokens: number;
  reasoningTokens: number;
}

export interface TelemetrySummary {
  engine: TurnTelemetry["engine"] | undefined;
  model: string | undefined;
  p50LatencyMs: number;
  firstPassSchemaRate: number;
  totalViolations: number;
  cacheHitRate: number;
  usage: NormalizedTokenUsage;
}

function percentile(sortedValues: number[], percentileValue: number): number {
  if (sortedValues.length === 0) return 0;
  const index = Math.max(0, Math.ceil((percentileValue / 100) * sortedValues.length) - 1);
  return sortedValues[index] ?? 0;
}

export function summarizeTelemetry(telemetry: readonly TurnTelemetry[]): TelemetrySummary {
  const latest = telemetry.at(-1);
  const latencies = telemetry.map((entry) => entry.latencyMs).sort((left, right) => left - right);
  const firstPassTurns = telemetry.filter((entry) => !entry.repaired).length;
  const usage: NormalizedTokenUsage = {
    promptTokens: telemetry.reduce((total, entry) => total + entry.usage.promptTokens, 0),
    completionTokens: telemetry.reduce((total, entry) => total + entry.usage.completionTokens, 0),
    totalTokens: telemetry.reduce((total, entry) => total + entry.usage.totalTokens, 0),
    cachedTokens: telemetry.reduce((total, entry) => total + (entry.usage.cachedTokens ?? 0), 0),
    reasoningTokens: telemetry.reduce((total, entry) => total + (entry.usage.reasoningTokens ?? 0), 0),
  };

  return {
    engine: latest?.engine,
    model: latest?.model,
    p50LatencyMs: percentile(latencies, 50),
    firstPassSchemaRate: telemetry.length > 0 ? (firstPassTurns / telemetry.length) * 100 : 0,
    totalViolations: telemetry.reduce((total, entry) => total + entry.violations.length, 0),
    cacheHitRate: usage.promptTokens > 0 ? (usage.cachedTokens / usage.promptTokens) * 100 : 0,
    usage,
  };
}
