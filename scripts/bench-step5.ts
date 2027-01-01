import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { FLAGSHIP_CASES, getFlagshipCase } from "../src/cases";
import { lastSignalDeck4 } from "../src/cases/last-signal-deck-4";
import { getRuntimeConfig, type RuntimeConfig } from "../src/lib/config";
import { applyContinuityGuard } from "../src/lib/continuity-guard";
import { runMockForge, runMockTurn } from "../src/lib/mock-director";
import {
  ACCUSATION_EPILOGUE_JSON_SCHEMA,
  CASE_BLUEPRINT_JSON_SCHEMA,
  AccusationEpilogueSchema,
  CaseBlueprintSchema,
  STAGE_BEAT_JSON_SCHEMA,
  StageBeatSchema,
  createInitialLedger,
  solvePuzzleAttempt,
  type AccusationResult,
  type CaseBlueprint,
  type SessionLedger,
  type StageBeat,
} from "../src/lib/schema";
import { sealBlueprint } from "../src/lib/sealed-token";
import { callStep5Structured, type Step5Usage } from "../src/lib/stepfun-client";
import {
  buildAccusationMessages,
  buildForgeMessages,
  buildTurnMessages,
  type DirectorTurnInput,
} from "../src/lib/stepfun-prompts";
import { validateBlueprintIntegrity } from "../src/lib/validate-blueprint";
import { gradeAccusation } from "../src/lib/verdict";

export type BenchMode = "mock" | "live";
export type ScriptedTurnKind = "explore" | "false_probe" | "puzzle" | "true_probe" | "followup";

export interface ScriptedTurn {
  kind: ScriptedTurnKind;
  input: DirectorTurnInput;
  expectedContradictionId?: string;
}

export interface TurnMetric {
  caseId?: string;
  turn: number;
  kind: ScriptedTurnKind;
  repaired: boolean;
  latencyMs: number;
  promptTokens: number;
  completionTokens: number;
  cachedTokens: number;
  reasoningTokens: number;
  violations: string[];
  actualContradictionId: string | undefined;
  expectedContradictionId: string | undefined;
}

export interface BenchmarkVerdict {
  outcome: AccusationResult["outcome"];
  score: number;
}

export interface BenchmarkMetrics {
  generatedAt: string;
  mode: BenchMode;
  model: string;
  totalTurns: number;
  firstPassValidTurns: number;
  firstPassValidRate: number;
  repairedTurns: number;
  guardViolations: number;
  falsePositiveProbes: number;
  truePositiveProbes: number;
  falsePositives: number;
  truePositives: number;
  contradictionAccuracy: number;
  p50LatencyMs: number;
  p95LatencyMs: number;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  cachedTokens: number;
  reasoningTokens: number;
  cacheHitRate: number;
  verdictOutcome: AccusationResult["outcome"];
  verdictScore: number;
}

export interface CaseBenchmarkResult {
  caseId: string;
  title: string;
  metrics: BenchmarkMetrics;
  turns: TurnMetric[];
  verdict: BenchmarkVerdict;
}

export interface ForgeBenchmarkResult {
  mode: BenchMode;
  model: string;
  premise: string;
  repaired: boolean;
  latencyMs: number;
  usage: Step5Usage;
  valid: boolean;
  caseId: string;
  title: string;
  tokenBytes: number;
}

export interface BenchmarkResult {
  metrics: BenchmarkMetrics;
  turns: TurnMetric[];
  verdict: BenchmarkVerdict;
  markdownPath: string;
  jsonPath: string;
  cases: CaseBenchmarkResult[];
  forge?: ForgeBenchmarkResult;
}

export interface BenchmarkCliOptions {
  mode: BenchMode;
  caseId: string;
  includeForge: boolean;
}

export function buildScriptedTurns(blueprint: CaseBlueprint = lastSignalDeck4): ScriptedTurn[] {
  const initialClues = blueprint.clues.filter((clue) => clue.startsUnlocked);
  const contradictionFor = (suspectId: string, clueId: string) =>
    blueprint.hiddenTruth.keyContradictions.some(
      (contradiction) => contradiction.suspectId === suspectId && contradiction.clueId === clueId,
    );

  const investigationLockedClues = blueprint.clues.filter(
    (clue) => !clue.startsUnlocked && clue.id !== blueprint.puzzle.unlocksClueId,
  );
  const explore = blueprint.suspects.map((suspect, index) => {
    const clue =
      investigationLockedClues.length > 0
        ? investigationLockedClues[index % investigationLockedClues.length]
        : undefined;
    return {
      kind: "explore" as const,
      input: {
        action: clue
          ? `Ask ${suspect.name} to explain their timeline and exact whereabouts, then inspect ${clue.location} for physical evidence.`
          : `Ask ${suspect.name} to explain their timeline and exact whereabouts.`,
        targetSuspectId: suspect.id,
      },
    };
  });

  const falseProbes = blueprint.suspects.slice(0, 2).map((suspect, index) => {
    const clue =
      initialClues.find((candidate) => !contradictionFor(suspect.id, candidate.id)) ??
      initialClues[index % initialClues.length]!;
    return {
      kind: "false_probe" as const,
      input: {
        action: `Present “${clue.title}” to ${suspect.name} as a test of the timeline.`,
        targetSuspectId: suspect.id,
        presentedClueId: clue.id,
      },
    };
  });

  const puzzle: ScriptedTurn = {
    kind: "puzzle",
    input: {
      action: `Use the public evidence to solve the ${blueprint.puzzle.title}.`,
      targetSuspectId: blueprint.suspects[0]!.id,
    },
  };

  const trueProbes = blueprint.hiddenTruth.keyContradictions.map((contradiction) => {
    const suspect = blueprint.suspects.find((candidate) => candidate.id === contradiction.suspectId)!;
    const clue = blueprint.clues.find((candidate) => candidate.id === contradiction.clueId)!;
    return {
      kind: "true_probe" as const,
      input: {
        action: `Present “${clue.title}” to ${suspect.name} and press the exact contradiction.`,
        targetSuspectId: suspect.id,
        presentedClueId: clue.id,
      },
      expectedContradictionId: contradiction.id,
    };
  });

  const followups = Array.from({ length: 7 }, (_, index): ScriptedTurn => {
    const suspect = blueprint.suspects[index % blueprint.suspects.length]!;
    const referencedTurn = (index % 3) + 1;
    return {
      kind: "followup",
      input: {
        action:
          index === 6
            ? "Give a final cross-examination that preserves every earlier statement and contradiction."
            : `${suspect.name}, restate your Turn ${referencedTurn} timeline without changing any earlier detail.`,
        targetSuspectId: suspect.id,
      },
    };
  });

  return [...explore, ...falseProbes, puzzle, ...trueProbes, ...followups];
}

function percentile(sortedValues: number[], percentileValue: number): number {
  if (sortedValues.length === 0) return 0;
  const index = Math.max(0, Math.ceil((percentileValue / 100) * sortedValues.length) - 1);
  return sortedValues[index] ?? 0;
}

export function calculateMetrics(
  turns: TurnMetric[],
  verdict: BenchmarkVerdict,
  mode: BenchMode,
  model: string,
): BenchmarkMetrics {
  const firstPassValidTurns = turns.filter((turn) => !turn.repaired).length;
  const falseProbeTurns = turns.filter((turn) => turn.kind === "false_probe");
  const trueProbeTurns = turns.filter((turn) => turn.kind === "true_probe");
  const falsePositives = falseProbeTurns.filter((turn) => Boolean(turn.actualContradictionId)).length;
  const truePositives = trueProbeTurns.filter(
    (turn) => turn.expectedContradictionId && turn.actualContradictionId === turn.expectedContradictionId,
  ).length;
  const probeCount = falseProbeTurns.length + trueProbeTurns.length;
  const latencies = turns.map((turn) => turn.latencyMs).sort((left, right) => left - right);
  const promptTokens = turns.reduce((total, turn) => total + turn.promptTokens, 0);
  const completionTokens = turns.reduce((total, turn) => total + turn.completionTokens, 0);
  const cachedTokens = turns.reduce((total, turn) => total + turn.cachedTokens, 0);
  const reasoningTokens = turns.reduce((total, turn) => total + turn.reasoningTokens, 0);

  return {
    generatedAt: new Date().toISOString(),
    mode,
    model,
    totalTurns: turns.length,
    firstPassValidTurns,
    firstPassValidRate: turns.length > 0 ? (firstPassValidTurns / turns.length) * 100 : 0,
    repairedTurns: turns.length - firstPassValidTurns,
    guardViolations: turns.reduce((total, turn) => total + turn.violations.length, 0),
    falsePositiveProbes: falseProbeTurns.length,
    truePositiveProbes: trueProbeTurns.length,
    falsePositives,
    truePositives,
    contradictionAccuracy:
      probeCount > 0 ? ((truePositives + falseProbeTurns.length - falsePositives) / probeCount) * 100 : 0,
    p50LatencyMs: percentile(latencies, 50),
    p95LatencyMs: percentile(latencies, 95),
    promptTokens,
    completionTokens,
    totalTokens: promptTokens + completionTokens,
    cachedTokens,
    reasoningTokens,
    cacheHitRate: promptTokens > 0 ? (cachedTokens / promptTokens) * 100 : 0,
    verdictOutcome: verdict.outcome,
    verdictScore: verdict.score,
  };
}

export function renderMarkdownReport(
  metrics: BenchmarkMetrics,
  turns: TurnMetric[],
  verdict: BenchmarkVerdict,
  cases?: CaseBenchmarkResult[],
  forge?: ForgeBenchmarkResult,
): string {
  const modeLabel = metrics.mode === "mock" ? "Mock dry-run" : "Live Step 5";
  const multiCase = Boolean(cases && cases.length > 1);
  const rows = turns
    .map(
      (turn) =>
        `| ${multiCase ? `${turn.caseId ?? "—"} | ` : ""}${turn.turn} | ${turn.kind} | ${
          turn.repaired ? "yes" : "no"
        } | ${turn.actualContradictionId ?? "—"} | ${turn.violations.length} | ${turn.latencyMs} |`,
    )
    .join("\n");
  const caseRows = (cases ?? [])
    .map(
      (entry) =>
        `| ${entry.title} | ${entry.metrics.firstPassValidRate.toFixed(1)}% | ${entry.metrics.guardViolations} | ${entry.metrics.contradictionAccuracy.toFixed(1)}% | ${entry.metrics.p50LatencyMs} ms | ${entry.metrics.totalTokens} | ${entry.verdict.outcome} (${entry.verdict.score}/100) |`,
    )
    .join("\n");
  const ledgerDivider = multiCase
    ? "|---:|---:|---|---|---|---:|---:|"
    : "|---:|---|---|---|---:|---:|";

  return `# Step 5 · ${multiCase ? "multi-case continuity benchmark" : "15-turn continuity benchmark"}

> ${modeLabel} · ${metrics.model} · ${metrics.generatedAt}

## Summary

| Metric | Result |
|---|---:|
| First-pass JSON/Zod valid rate | ${metrics.firstPassValidRate.toFixed(1)}% |
| Repair-retry turns | ${metrics.repairedTurns} |
| Continuity Guard violations | ${metrics.guardViolations} |
| False-positive contradiction probes | ${metrics.falsePositives}/${metrics.falsePositiveProbes} |
| True-positive contradiction probes | ${metrics.truePositives}/${metrics.truePositiveProbes} |
| Contradiction accuracy | ${metrics.contradictionAccuracy.toFixed(1)}% |
| P50 latency | ${metrics.p50LatencyMs} ms |
| P95 latency | ${metrics.p95LatencyMs} ms |
| Prompt tokens | ${metrics.promptTokens} |
| Completion tokens | ${metrics.completionTokens} |
| Total tokens | ${metrics.totalTokens} |
| KV cache hit rate | ${metrics.cacheHitRate.toFixed(1)}% |
| Cached tokens | ${metrics.cachedTokens} |
| Reasoning tokens | ${metrics.reasoningTokens} |
| Final verdict | ${verdict.outcome} (${verdict.score}/100) |

${cases && cases.length > 1 ? `## Case results\n\n| Case | First-pass | Guard violations | Contradiction accuracy | P50 | Tokens | Verdict |\n|---|---:|---:|---:|---:|---:|---|\n${caseRows}\n` : ""}${forge ? `\n## Episode Forge\n\n| Metric | Result |\n|---|---:|\n| Compilation valid | ${forge.valid ? "yes" : "no"} |\n| Repair-retry used | ${forge.repaired ? "yes" : "no"} |\n| Latency | ${forge.latencyMs} ms |\n| Prompt tokens | ${forge.usage.promptTokens} |\n| Completion tokens | ${forge.usage.completionTokens} |\n| Total tokens | ${forge.usage.totalTokens} |\n| Cached tokens | ${forge.usage.cachedTokens} |\n| Reasoning tokens | ${forge.usage.reasoningTokens} |\n| Sealed v2 token | ${forge.tokenBytes} bytes |\n` : ""}
## Turn ledger

| ${multiCase ? "Case | " : ""}Turn | Kind | Repaired | Contradiction | Violations | Latency (ms) |
${ledgerDivider}
${rows}

## Notes

- Each case uses 3 exploratory questions, 2 false-contradiction probes, 1 puzzle trigger, 2 true-contradiction confrontations, and 7 memory follow-ups.
- Mock mode is deterministic, offline, and intended for CI self-checks. It does not measure real model quality.
- Live mode requires \`STEPFUN_API_KEY\` and writes the same report after ${metrics.totalTurns} real Step 5 director turns plus final accusation grading.
`;
}

async function runCaseBenchmark(
  blueprint: CaseBlueprint,
  options: { mode: BenchMode; config?: RuntimeConfig },
): Promise<CaseBenchmarkResult> {
  const config = options.config ?? getRuntimeConfig();
  let ledger: SessionLedger = createInitialLedger(blueprint, `benchmark-${blueprint.id}`);
  const scriptedTurns = buildScriptedTurns(blueprint);
  const turnMetrics: TurnMetric[] = [];

  for (const [index, scripted] of scriptedTurns.entries()) {
    if (scripted.kind === "puzzle") {
      if (solvePuzzleAttempt(blueprint.puzzle, blueprint.puzzle.solution)) {
        ledger = {
          ...ledger,
          puzzleSolved: true,
          unlockedClueIds: [...new Set([...ledger.unlockedClueIds, blueprint.puzzle.unlocksClueId])],
        };
      }
    }

    let rawBeat: StageBeat;
    let repaired = false;
    let latencyMs = 0;
    let promptTokens = 0;
    let completionTokens = 0;
    let cachedTokens = 0;
    let reasoningTokens = 0;

    if (options.mode === "mock") {
      rawBeat = runMockTurn(blueprint, ledger, scripted.input);
    } else {
      const result = await callStep5Structured({
        schema: StageBeatSchema,
        jsonSchemaName: "stage_beat",
        jsonSchema: STAGE_BEAT_JSON_SCHEMA,
        messages: buildTurnMessages(blueprint, ledger, scripted.input),
        temperature: 0.4,
        reasoningEffort: config.reasoningEffort ?? "low",
        timeoutMs: 45_000,
        config,
      });
      rawBeat = result.data;
      repaired = result.repaired;
      latencyMs = result.latencyMs;
      promptTokens = result.usage.promptTokens;
      completionTokens = result.usage.completionTokens;
      cachedTokens = result.usage.cachedTokens;
      reasoningTokens = result.usage.reasoningTokens;
    }

    const guarded = applyContinuityGuard(
      blueprint,
      ledger,
      rawBeat,
      scripted.input.action,
      scripted.input.presentedClueId,
      scripted.input.targetSuspectId,
    );
    ledger = guarded.nextLedger;
    turnMetrics.push({
      caseId: blueprint.id,
      turn: index + 1,
      kind: scripted.kind,
      repaired,
      latencyMs,
      promptTokens,
      completionTokens,
      cachedTokens,
      reasoningTokens,
      violations: guarded.violations,
      actualContradictionId: guarded.sanitizedBeat.contradictionVerified?.contradictionId,
      expectedContradictionId: scripted.expectedContradictionId,
    });
  }

  const accusation = {
    suspectId: blueprint.hiddenTruth.culpritId,
    clueIds: blueprint.hiddenTruth.keyContradictions.map((contradiction) => contradiction.clueId),
    motive: blueprint.hiddenTruth.realMotive,
  };
  let narrativeExplanation: string | undefined;
  if (options.mode === "live") {
    const epilogue = await callStep5Structured({
      schema: AccusationEpilogueSchema,
      jsonSchemaName: "accusation_epilogue",
      jsonSchema: ACCUSATION_EPILOGUE_JSON_SCHEMA,
      messages: buildAccusationMessages(blueprint, ledger, accusation),
      temperature: 0.4,
      reasoningEffort: config.reasoningEffort ?? "low",
      timeoutMs: 45_000,
      config,
    });
    narrativeExplanation = epilogue.data.explanation;
  }
  const verdict = gradeAccusation(blueprint, ledger, accusation, narrativeExplanation);
  const verdictSummary: BenchmarkVerdict = { outcome: verdict.outcome, score: verdict.score };
  const metrics = calculateMetrics(turnMetrics, verdictSummary, options.mode, config.model);
  return {
    caseId: blueprint.id,
    title: blueprint.title,
    metrics,
    turns: turnMetrics,
    verdict: verdictSummary,
  };
}

const FORGE_BENCHMARK_PREMISE = "A poisoned espresso during a chess tiebreak in Prague.";

async function runForgeBenchmark(options: {
  mode: BenchMode;
  config: RuntimeConfig;
}): Promise<ForgeBenchmarkResult> {
  let blueprint: CaseBlueprint;
  let repaired = false;
  let latencyMs = 0;
  let usage: Step5Usage = {
    promptTokens: 0,
    completionTokens: 0,
    totalTokens: 0,
    cachedTokens: 0,
    reasoningTokens: 0,
  };

  if (options.mode === "mock") {
    blueprint = runMockForge(FORGE_BENCHMARK_PREMISE);
  } else {
    const result = await callStep5Structured({
      schema: CaseBlueprintSchema,
      jsonSchemaName: "case_blueprint",
      jsonSchema: CASE_BLUEPRINT_JSON_SCHEMA,
      messages: buildForgeMessages(FORGE_BENCHMARK_PREMISE),
      temperature: 0.7,
      reasoningEffort: options.config.reasoningEffort ?? "low",
      timeoutMs: 75_000,
      config: options.config,
    });
    blueprint = result.data;
    repaired = result.repaired;
    latencyMs = result.latencyMs;
    usage = result.usage;
  }

  const validated = validateBlueprintIntegrity(blueprint);
  const caseToken = sealBlueprint(validated);
  return {
    mode: options.mode,
    model: options.config.model,
    premise: FORGE_BENCHMARK_PREMISE,
    repaired,
    latencyMs,
    usage,
    valid: true,
    caseId: validated.id,
    title: validated.title,
    tokenBytes: Buffer.byteLength(caseToken, "utf8"),
  };
}

function aggregateVerdicts(verdicts: BenchmarkVerdict[]): BenchmarkVerdict {
  const outcome: BenchmarkVerdict["outcome"] = verdicts.every((entry) => entry.outcome === "solved")
    ? "solved"
    : verdicts.some((entry) => entry.outcome !== "cold_case")
      ? "partial"
      : "cold_case";
  const score = Math.round(
    verdicts.reduce((total, entry) => total + entry.score, 0) / Math.max(1, verdicts.length),
  );
  return { outcome, score };
}

export async function runBenchmark(options: {
  mode: BenchMode;
  reportDir?: string;
  config?: RuntimeConfig;
  caseId?: string;
  includeForge?: boolean;
}): Promise<BenchmarkResult> {
  const config = options.config ?? getRuntimeConfig();
  if (options.mode === "live" && !config.apiKey) {
    throw new Error("STEPFUN_API_KEY is required for a live benchmark");
  }

  const caseId = options.caseId ?? lastSignalDeck4.id;
  const blueprints = caseId === "all" ? [...FLAGSHIP_CASES] : [getFlagshipCase(caseId)];
  const cases: CaseBenchmarkResult[] = [];
  for (const blueprint of blueprints) {
    cases.push(await runCaseBenchmark(blueprint, { mode: options.mode, config }));
  }

  const turns = cases.flatMap((entry) => entry.turns);
  const verdict = aggregateVerdicts(cases.map((entry) => entry.verdict));
  const metrics = calculateMetrics(turns, verdict, options.mode, config.model);
  const forge = options.includeForge
    ? await runForgeBenchmark({ mode: options.mode, config })
    : undefined;
  const markdown = renderMarkdownReport(metrics, turns, verdict, cases, forge);
  const reportDir = options.reportDir ?? join(process.cwd(), "docs", "benchmarks");
  await mkdir(reportDir, { recursive: true });
  const reportName =
    caseId === "all"
      ? "step5-all-cases-report"
      : caseId === lastSignalDeck4.id
        ? "step5-15turn-report"
        : `step5-${caseId}-report`;
  const markdownPath = join(reportDir, `${reportName}.md`);
  const jsonPath = join(reportDir, `${reportName}.json`);
  await writeFile(markdownPath, markdown, "utf8");
  await writeFile(
    jsonPath,
    JSON.stringify({ metrics, turns, verdict, cases, ...(forge ? { forge } : {}) }, null, 2),
    "utf8",
  );

  return { metrics, turns, verdict, markdownPath, jsonPath, cases, forge };
}

export function parseBenchmarkArgs(args: readonly string[]): BenchmarkCliOptions {
  let mode: BenchMode = "live";
  let caseId = lastSignalDeck4.id;
  let includeForge = false;

  for (let index = 0; index < args.length; index += 1) {
    const argument = args[index]!;
    if (argument === "--mock") {
      mode = "mock";
      continue;
    }
    if (argument === "--include-forge") {
      includeForge = true;
      continue;
    }
    if (argument === "--case") {
      const value = args[index + 1];
      if (!value || value.startsWith("--")) throw new Error("--case requires a value");
      caseId = value;
      index += 1;
      continue;
    }
    if (argument.startsWith("--case=")) {
      caseId = argument.slice("--case=".length);
      if (!caseId) throw new Error("--case requires a value");
      continue;
    }
    throw new Error(`Unknown benchmark argument: ${argument}`);
  }

  return { mode, caseId, includeForge };
}

function isMainModule(): boolean {
  return Boolean(process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href);
}

if (isMainModule()) {
  const options = parseBenchmarkArgs(process.argv.slice(2));
  runBenchmark(options)
    .then((result) => {
      console.log(
        `Benchmark complete: ${result.metrics.totalTurns} turns across ${result.cases.length} case(s) (${options.mode})`,
      );
      if (result.forge) {
        console.log(`Episode Forge: ${result.forge.valid ? "valid" : "invalid"} · ${result.forge.tokenBytes} byte token`);
      }
      console.log(`Markdown: ${result.markdownPath}`);
      console.log(`JSON: ${result.jsonPath}`);
      console.log(`Contradiction accuracy: ${result.metrics.contradictionAccuracy.toFixed(1)}%`);
    })
    .catch((error: unknown) => {
      console.error(error instanceof Error ? error.message : "Benchmark failed");
      process.exitCode = 1;
    });
}
