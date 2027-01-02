import { FORMAL_PROOF_SUMMARY } from "./formal-proofs";
import {
  buildDirectorTurnLog,
  summarizeTelemetry,
  type DirectorTurnTelemetryEntry,
  type TurnTelemetry,
} from "./director-telemetry";
import type { PublicCaseView, SessionLedger } from "./schema";

export interface ClimaxMilestone {
  id: string;
  turn: number | null;
  kind: "opening" | "clue" | "contradiction" | "puzzle" | "verdict";
  label: string;
  detail: string;
}

function escapeMarkdownInline(value: string): string {
  return value
    .replace(/\r?\n+/g, " ")
    .replace(/([\\`*_[\]<>#|])/g, "\\$1")
    .trim();
}

function escapeMarkdownMultiline(value: string): string {
  const normalized = value.replace(/\r\n/g, "\n").trim();
  if (!normalized.includes("\n")) {
    return escapeMarkdownInline(normalized);
  }
  return normalized
    .split("\n")
    .map((line) =>
      line
        .replace(/([\\`*_[\]<>#|])/g, "\\$1")
        .replace(/^(\s*)([-+])(\s)/, "$1\\$2$3")
        .replace(/^(\s*)(\d+)\.(\s)/, "$1$2\\.$3"),
    )
    .join("  \n  ");
}

export function buildClimaxTimeline(
  caseView: PublicCaseView,
  ledger: SessionLedger,
): ClimaxMilestone[] {
  const opening: ClimaxMilestone = {
    id: "opening",
    turn: 0,
    kind: "opening",
    label: "Curtain rise",
    detail: caseView.openingScene.dialogue,
  };

  const middle: ClimaxMilestone[] = [];
  const clueTitle = (id: string) => caseView.clues.find((clue) => clue.id === id)?.title ?? id;
  const suspectName = (id: string) =>
    caseView.suspects.find((suspect) => suspect.id === id)?.name ?? id;

  for (const entry of [...ledger.history].sort((a, b) => a.turn - b.turn)) {
    if (entry.turn === 0) continue;
    if (entry.beat.unlockedClueIds.length > 0) {
      middle.push({
        id: `clue:${entry.turn}:${entry.beat.unlockedClueIds[0]}`,
        turn: entry.turn,
        kind: "clue",
        label: `Evidence uncovered`,
        detail: entry.beat.unlockedClueIds.map(clueTitle).join(", "),
      });
    }
    if (entry.beat.contradictionVerified) {
      const c = entry.beat.contradictionVerified;
      middle.push({
        id: `contradiction:${entry.turn}:${c.contradictionId}`,
        turn: entry.turn,
        kind: "contradiction",
        label: `Contradiction exposed · ${suspectName(c.suspectId)}`,
        detail: `${clueTitle(c.clueId)} — ${c.explanation}`,
      });
    }
  }

  if (ledger.puzzleSolved) {
    middle.push({
      id: "puzzle_solved",
      turn: ledger.puzzleSolvedTurn ?? null,
      kind: "puzzle",
      label: `Mechanism cracked · ${caseView.puzzle.title}`,
      detail: `Unlocked ${clueTitle(caseView.puzzle.unlocksClueId)}.`,
    });
  }

  const kindRank: Record<ClimaxMilestone["kind"], number> = {
    opening: 0,
    clue: 1,
    contradiction: 2,
    puzzle: 3,
    verdict: 4,
  };
  middle.sort((left, right) => {
    if (left.turn === null && right.turn === null) return kindRank[left.kind] - kindRank[right.kind];
    if (left.turn === null) return 1;
    if (right.turn === null) return -1;
    return left.turn - right.turn || kindRank[left.kind] - kindRank[right.kind];
  });

  const milestones: ClimaxMilestone[] = [opening, ...middle];

  if (ledger.verdict) {
    const accused = suspectName(ledger.verdict.accusedSuspectId);
    milestones.push({
      id: "verdict",
      turn: ledger.turn,
      kind: "verdict",
      label: `Final verdict · ${ledger.verdict.outcome.toUpperCase()} (${ledger.verdict.score}/100)`,
      detail: `Accused ${accused}. ${ledger.verdict.explanation}`,
    });
  }

  return milestones;
}

/**
 * Exports a Judge Session Dossier in Markdown.
 * Strictly spoiler-free before a verdict is sealed: never emits hiddenTruth,
 * culpritId, suspect secretTruth/motive, or puzzle.solution pre-verdict.
 */
export function formatJudgeSessionMarkdown(
  caseView: PublicCaseView,
  ledger: SessionLedger,
  telemetry: readonly TurnTelemetry[],
  turnLog?: readonly DirectorTurnTelemetryEntry[],
): string {
  const summary = summarizeTelemetry(telemetry);
  const log = [...(turnLog && turnLog.length > 0 ? turnLog : buildDirectorTurnLog(telemetry))].sort(
    (a, b) => a.turn - b.turn,
  );
  const engineLabel =
    summary.engine === "step5"
      ? `Live · Step 5 (${summary.model ?? "step-5"})`
      : summary.engine === "mock"
        ? "Offline Demo (Mock Director)"
        : "No turns recorded";

  const lines: string[] = [
    `# Step Theater — Judge Session Dossier`,
    "",
    `- **Case**: ${escapeMarkdownInline(caseView.title)} (\`${caseView.id}\`)`,
    `- **Engine**: ${escapeMarkdownInline(engineLabel)}`,
    `- **Turns**: ${ledger.turn} / ${caseView.maxTurns}`,
    `- **Unlocked clues**: ${ledger.unlockedClueIds.length}`,
    `- **Puzzle solved**: ${ledger.puzzleSolved ? "yes" : "no"}`,
    `- **Verified contradictions**: ${ledger.verifiedContradictionIds.length}`,
    `- **Formal verification core**: 6 engines (${FORMAL_PROOF_SUMMARY.report.totalChecks} checks, ${FORMAL_PROOF_SUMMARY.witnesses.label}, Lean 4 0 sorry, TLC ${FORMAL_PROOF_SUMMARY.tlcDistinctStates} states)`,
    "",
    "## Director Telemetry",
    "",
    `| Metric | Value |`,
    `|---|---:|`,
    `| Sampled turns | ${telemetry.length} |`,
    `| P50 latency | ${telemetry.length > 0 ? `${summary.p50LatencyMs} ms` : "—"} |`,
    `| First-pass strict schema | ${telemetry.length > 0 ? `${summary.firstPassSchemaRate.toFixed(1)}%` : "—"} |`,
    `| KV cache hit rate | ${summary.usage.promptTokens > 0 ? `${summary.cacheHitRate.toFixed(1)}%` : "—"} |`,
    `| Prompt / Cached / Reasoning tokens | ${summary.usage.promptTokens} / ${summary.usage.cachedTokens} / ${summary.usage.reasoningTokens} |`,
    `| Continuity Guard violations | ${summary.totalViolations} |`,
    "",
  ];

  if (log.length > 0) {
    lines.push("## Turn-by-Turn Telemetry", "");
    lines.push("| Turn | Latency | Prompt | Cached | Cache % | Reasoning | Violations |");
    lines.push("|---:|---:|---:|---:|---:|---:|---:|");
    for (const entry of log) {
      lines.push(
        `| ${String(entry.turn).padStart(2, "0")} | ${entry.latencyMs} ms | ${entry.promptTokens} | ${entry.cachedTokens} | ${entry.cacheHitRate.toFixed(1)}% | ${entry.reasoningTokens} | ${entry.violations.length} |`,
      );
    }
    lines.push("");
  }

  lines.push("## Playscript Transcript", "");
  for (const entry of [...ledger.history].sort((a, b) => a.turn - b.turn)) {
    lines.push(
      `### Turn ${String(entry.turn).padStart(2, "0")} — ${escapeMarkdownInline(entry.playerAction)}`,
    );
    lines.push(
      `- **${escapeMarkdownInline(entry.beat.speakerName)}**: “${escapeMarkdownMultiline(entry.beat.dialogue)}”`,
    );
    if (entry.beat.interjection) {
      lines.push(
        `- *${escapeMarkdownInline(entry.beat.interjection.speakerName)} interjects*: “${escapeMarkdownMultiline(entry.beat.interjection.line)}”`,
      );
    }
    if (entry.beat.contradictionVerified) {
      lines.push(
        `- **Contradiction verified**: ${escapeMarkdownMultiline(entry.beat.contradictionVerified.explanation)}`,
      );
    }
    lines.push("");
  }

  if (ledger.verdict) {
    lines.push("## Sealed Verdict & Hidden Truth (Post-Verdict)", "");
    lines.push(`- **Outcome**: ${ledger.verdict.outcome.toUpperCase()} (${ledger.verdict.score}/100)`);
    lines.push(`- **Explanation**: ${escapeMarkdownMultiline(ledger.verdict.explanation)}`);
    lines.push(`- **Real motive**: ${escapeMarkdownMultiline(ledger.verdict.hiddenTruth.realMotive)}`);
    lines.push(`- **Method**: ${escapeMarkdownMultiline(ledger.verdict.hiddenTruth.methodSummary)}`);
    lines.push("");
  } else {
    lines.push("## Verdict Status", "", "_Verdict not yet sealed. Server-only secrets remain omitted._", "");
  }

  return lines.join("\n");
}
