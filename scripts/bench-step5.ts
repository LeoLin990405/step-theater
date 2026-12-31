import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { lastSignalDeck4 } from "../src/cases/last-signal-deck-4";
import { getRuntimeConfig, type RuntimeConfig } from "../src/lib/config";
import { applyContinuityGuard } from "../src/lib/continuity-guard";
import { runMockTurn } from "../src/lib/mock-director";
import {
  ACCUSATION_EPILOGUE_JSON_SCHEMA,
  AccusationEpilogueSchema,
  STAGE_BEAT_JSON_SCHEMA,
  StageBeatSchema,
  createInitialLedger,
  type AccusationResult,
  type SessionLedger,
  type StageBeat,
} from "../src/lib/schema";
import { callStep5Structured } from "../src/lib/stepfun-client";
import {
  buildAccusationMessages,
  buildTurnMessages,
  type DirectorTurnInput,
} from "../src/lib/stepfun-prompts";
import { gradeAccusation } from "../src/lib/verdict";

export type BenchMode = "mock" | "live";
export type ScriptedTurnKind = "explore" | "false_probe" | "puzzle" | "true_probe" | "followup";

export interface ScriptedTurn {
  kind: ScriptedTurnKind;
  input: DirectorTurnInput;
  expectedContradictionId?: string;
}

export interface TurnMetric {
  turn: number;
  kind: ScriptedTurnKind;
  repaired: boolean;
  latencyMs: number;
  promptTokens: number;
  completionTokens: number;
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
  verdictOutcome: AccusationResult["outcome"];
  verdictScore: number;
}

export interface BenchmarkResult {
  metrics: BenchmarkMetrics;
  turns: TurnMetric[];
  verdict: BenchmarkVerdict;
  markdownPath: string;
  jsonPath: string;
}

export function buildScriptedTurns(): ScriptedTurn[] {
  return [
    {
      kind: "explore",
      input: {
        action: "Ask Voss to account for his engine-room alibi from 01:30 to 03:00.",
        targetSuspectId: "suspect_voss",
      },
    },
    {
      kind: "explore",
      input: {
        action: "Ask Dr. Lind to explain the OTDR trace and the exact interruption time.",
        targetSuspectId: "suspect_lind",
      },
    },
    {
      kind: "explore",
      input: {
        action: "Ask Ruiz why the Deck 4 hatch alarm never sounded.",
        targetSuspectId: "suspect_ruiz",
      },
    },
    {
      kind: "false_probe",
      input: {
        action: "Present the OTDR spike to Voss as if it proves he left the engine room.",
        targetSuspectId: "suspect_voss",
        presentedClueId: "clue_otdr_spike",
      },
    },
    {
      kind: "false_probe",
      input: {
        action: "Present the burnt lift relay to Lind and accuse her of taking the lift.",
        targetSuspectId: "suspect_lind",
        presentedClueId: "clue_burnt_relay",
      },
    },
    {
      kind: "puzzle",
      input: {
        action: "Use the OTDR timestamp to override the cutter-cage relay.",
        targetSuspectId: "suspect_voss",
      },
    },
    {
      kind: "true_probe",
      input: {
        action: "Present the burnt lift relay to Voss and press him on the 02:11 lift draw.",
        targetSuspectId: "suspect_voss",
        presentedClueId: "clue_burnt_relay",
      },
      expectedContradictionId: "c1_voss_lift",
    },
    {
      kind: "true_probe",
      input: {
        action: "Present the micro-shear photo to Voss and challenge the storm-tension story.",
        targetSuspectId: "suspect_voss",
        presentedClueId: "clue_micro_shear",
      },
      expectedContradictionId: "c2_voss_shear",
    },
    {
      kind: "followup",
      input: {
        action: "Voss, reconcile your Turn 1 engine-room statement with the Turn 7 lift relay.",
        targetSuspectId: "suspect_voss",
      },
    },
    {
      kind: "followup",
      input: {
        action: "Dr. Lind, restate your Turn 2 OTDR explanation without changing the timestamp.",
        targetSuspectId: "suspect_lind",
      },
    },
    {
      kind: "followup",
      input: {
        action: "Ruiz, restate your Turn 3 hatch-alarm statement and explain the muted buzzer.",
        targetSuspectId: "suspect_ruiz",
      },
    },
    {
      kind: "followup",
      input: {
        action: "Voss, explain why the Turn 4 OTDR spike did not place you on Deck 4.",
        targetSuspectId: "suspect_voss",
      },
    },
    {
      kind: "followup",
      input: {
        action: "Dr. Lind, explain why the Turn 5 lift relay was irrelevant to your alibi.",
        targetSuspectId: "suspect_lind",
      },
    },
    {
      kind: "followup",
      input: {
        action: "Voss, connect the Turn 7 lift contradiction to the Turn 8 cutter photograph.",
        targetSuspectId: "suspect_voss",
      },
    },
    {
      kind: "followup",
      input: {
        action: "Give a final cross-examination that preserves every earlier statement and contradiction.",
        targetSuspectId: "suspect_voss",
      },
    },
  ];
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
    verdictOutcome: verdict.outcome,
    verdictScore: verdict.score,
  };
}

export function renderMarkdownReport(
  metrics: BenchmarkMetrics,
  turns: TurnMetric[],
  verdict: BenchmarkVerdict,
): string {
  const modeLabel = metrics.mode === "mock" ? "Mock dry-run" : "Live Step 5";
  const rows = turns
    .map(
      (turn) =>
        `| ${turn.turn} | ${turn.kind} | ${turn.repaired ? "yes" : "no"} | ${
          turn.actualContradictionId ?? "—"
        } | ${turn.violations.length} | ${turn.latencyMs} |`,
    )
    .join("\n");

  return `# Step 5 · 15-turn continuity benchmark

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
| Final verdict | ${verdict.outcome} (${verdict.score}/100) |

## Turn ledger

| Turn | Kind | Repaired | Contradiction | Violations | Latency (ms) |
|---:|---|---|---|---:|---:|
${rows}

## Notes

- The scripted mix is 3 exploratory questions, 2 false-contradiction probes, 1 puzzle trigger, 2 true-contradiction confrontations, and 7 memory follow-ups.
- Mock mode is deterministic, offline, and intended for CI self-checks. It does not measure real model quality.
- Live mode requires \`STEPFUN_API_KEY\` and writes the same report after 15 real Step 5 director turns plus final accusation grading.
`;
}

export async function runBenchmark(options: {
  mode: BenchMode;
  reportDir?: string;
  config?: RuntimeConfig;
}): Promise<BenchmarkResult> {
  const config = options.config ?? getRuntimeConfig();
  if (options.mode === "live" && !config.apiKey) {
    throw new Error("STEPFUN_API_KEY is required for a live benchmark");
  }

  const blueprint = lastSignalDeck4;
  let ledger: SessionLedger = createInitialLedger(blueprint, "benchmark-session");
  const scriptedTurns = buildScriptedTurns();
  const turnMetrics: TurnMetric[] = [];

  for (const [index, scripted] of scriptedTurns.entries()) {
    if (scripted.kind === "puzzle") {
      ledger = {
        ...ledger,
        puzzleSolved: true,
        unlockedClueIds: [...new Set([...ledger.unlockedClueIds, blueprint.puzzle.unlocksClueId])],
      };
    }

    let rawBeat: StageBeat;
    let repaired = false;
    let latencyMs = 0;
    let promptTokens = 0;
    let completionTokens = 0;

    if (options.mode === "mock") {
      rawBeat = runMockTurn(blueprint, ledger, scripted.input);
    } else {
      const result = await callStep5Structured({
        schema: StageBeatSchema,
        jsonSchemaName: "stage_beat",
        jsonSchema: STAGE_BEAT_JSON_SCHEMA,
        messages: buildTurnMessages(blueprint, ledger, scripted.input),
        temperature: 0.4,
        config,
      });
      rawBeat = result.data;
      repaired = result.repaired;
      latencyMs = result.latencyMs;
      promptTokens = result.usage.promptTokens;
      completionTokens = result.usage.completionTokens;
    }

    const guarded = applyContinuityGuard(
      blueprint,
      ledger,
      rawBeat,
      scripted.input.action,
      scripted.input.presentedClueId,
    );
    ledger = guarded.nextLedger;
    turnMetrics.push({
      turn: index + 1,
      kind: scripted.kind,
      repaired,
      latencyMs,
      promptTokens,
      completionTokens,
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
      config,
    });
    narrativeExplanation = epilogue.data.explanation;
  }
  const verdict = gradeAccusation(blueprint, ledger, accusation, narrativeExplanation);
  const verdictSummary: BenchmarkVerdict = { outcome: verdict.outcome, score: verdict.score };
  const metrics = calculateMetrics(turnMetrics, verdictSummary, options.mode, config.model);
  const markdown = renderMarkdownReport(metrics, turnMetrics, verdictSummary);
  const reportDir = options.reportDir ?? join(process.cwd(), "docs", "benchmarks");
  await mkdir(reportDir, { recursive: true });
  const markdownPath = join(reportDir, "step5-15turn-report.md");
  const jsonPath = join(reportDir, "step5-15turn-report.json");
  await writeFile(markdownPath, markdown, "utf8");
  await writeFile(
    jsonPath,
    JSON.stringify({ metrics, turns: turnMetrics, verdict: verdictSummary }, null, 2),
    "utf8",
  );

  return { metrics, turns: turnMetrics, verdict: verdictSummary, markdownPath, jsonPath };
}

function isMainModule(): boolean {
  return Boolean(process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href);
}

if (isMainModule()) {
  const mode: BenchMode = process.argv.includes("--mock") ? "mock" : "live";
  runBenchmark({ mode })
    .then((result) => {
      console.log(`Benchmark complete: ${result.metrics.totalTurns} turns (${mode})`);
      console.log(`Markdown: ${result.markdownPath}`);
      console.log(`JSON: ${result.jsonPath}`);
      console.log(`Contradiction accuracy: ${result.metrics.contradictionAccuracy.toFixed(1)}%`);
    })
    .catch((error: unknown) => {
      console.error(error instanceof Error ? error.message : "Benchmark failed");
      process.exitCode = 1;
    });
}
