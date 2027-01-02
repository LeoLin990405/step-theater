"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Activity, Download, Fingerprint, X } from "lucide-react";
import { formatJudgeSessionMarkdown } from "../lib/case-export";
import {
  buildDirectorTurnLog,
  summarizeTelemetry,
  type DirectorTurnTelemetryEntry,
  type TurnTelemetry,
} from "../lib/director-telemetry";
import { StageBeatSchema, type PublicCaseView, type SessionLedger, type StageBeat } from "../lib/schema";
import { FORMAL_PROOF_SUMMARY } from "../lib/formal-proofs";
import { useModalFocus } from "../lib/use-modal-focus";

interface DirectorInspectorDrawerProps {
  open: boolean;
  telemetry: readonly TurnTelemetry[];
  turnLog?: readonly DirectorTurnTelemetryEntry[];
  currentBeat: StageBeat;
  verdict: SessionLedger["verdict"];
  caseView?: PublicCaseView;
  ledger?: SessionLedger;
  onClose: () => void;
  runtime?: { engine: "mock" | "step5"; model: string };
}

type InspectorTab = "beat" | "proofs" | "truth";

export function DirectorInspectorDrawer({
  open,
  telemetry,
  turnLog,
  currentBeat,
  verdict,
  caseView,
  ledger,
  onClose,
  runtime,
}: DirectorInspectorDrawerProps) {
  const titleId = useId();
  const dialogRef = useRef<HTMLElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const [requestedTab, setRequestedTab] = useState<InspectorTab>("beat");
  const [exportStatus, setExportStatus] = useState<string | null>(null);
  const summary = summarizeTelemetry(telemetry);
  const effectiveTurnLog = [
    ...(turnLog && turnLog.length > 0 ? turnLog : buildDirectorTurnLog(telemetry)),
  ].sort((left, right) => left.turn - right.turn);
  const engine = summary.engine ?? runtime?.engine;
  const model = summary.model ?? runtime?.model;
  const activeTab: InspectorTab = requestedTab === "truth" && !verdict ? "beat" : requestedTab;
  const sanitizedBeat = StageBeatSchema.parse(currentBeat);

  useEffect(() => {
    if (!open) return;
    setRequestedTab("beat");
    setExportStatus(null);
  }, [open]);

  useModalFocus(open, dialogRef, onClose, { initialFocusRef: closeRef });

  if (!open) return null;

  async function exportJudgeDossier() {
    if (!caseView || !ledger) return;
    const markdown = formatJudgeSessionMarkdown(caseView, ledger, telemetry, effectiveTurnLog);
    try {
      const blob = new Blob([markdown], { type: "text/markdown;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `step-theater-${caseView.id}-turn-${String(ledger.turn).padStart(2, "0")}.md`;
      anchor.click();
      URL.revokeObjectURL(url);
      setExportStatus("Judge dossier (.md) downloaded.");
    } catch {
      try {
        await navigator.clipboard.writeText(markdown);
        setExportStatus("Judge dossier copied to clipboard.");
      } catch {
        setExportStatus("Export unavailable in this browser.");
      }
    }
  }

  const engineLabel =
    engine === "step5" ? "Live · Step 5" : engine === "mock" ? "Offline Demo" : "Awaiting first turn";

  return (
    <div
      className="fixed inset-0 z-[60] flex justify-end bg-stage-ink/82 backdrop-blur-[2px]"
      role="presentation"
      onClick={onClose}
    >
      <section
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        data-director-inspector="true"
        className="flex h-full w-full max-w-2xl flex-col border-l border-stage-line bg-stage-ink shadow-[-24px_0_80px_rgba(0,0,0,.48)]"
        onClick={(event) => event.stopPropagation()}
      >
        <header className="border-b border-stage-line bg-stage-surface px-5 py-4 sm:px-7">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="font-mono text-[11px] text-amber-spot">Judge proof mode</p>
              <h2 id={titleId} className="mt-1 font-serif text-3xl text-stage-chalk">
                Director Inspector
              </h2>
              <p className="mt-2 text-sm text-muted-chalk">
                Structured-output telemetry from the current session.
              </p>
            </div>
            <div className="flex items-center gap-2">
              {caseView && ledger && (
                <button
                  type="button"
                  onClick={() => void exportJudgeDossier()}
                  className="inline-flex items-center gap-1.5 border border-amber-spot/60 px-3 py-2 text-xs font-medium text-amber-spot hover:bg-amber-spot/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-spot"
                >
                  <Download size={14} aria-hidden="true" />
                  Export .md
                </button>
              )}
              <button
                ref={closeRef}
                type="button"
                onClick={onClose}
                aria-label="Close Director Inspector"
                className="border border-stage-line p-2 text-muted-chalk hover:text-stage-chalk focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-spot"
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>
          </div>
          {exportStatus && (
            <p role="status" className="mt-2 font-mono text-[11px] text-amber-spot">
              {exportStatus}
            </p>
          )}
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5 sm:px-7 sm:py-6">
          <dl className="grid gap-3 sm:grid-cols-2" aria-label="Director telemetry summary">
            <div className="border border-stage-line bg-stage-surface p-4 sm:col-span-2">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span
                    className={`flex h-9 w-9 items-center justify-center border ${
                      engine === "step5"
                        ? "border-amber-spot/60 text-amber-spot"
                        : "border-stage-line text-muted-chalk"
                    }`}
                    aria-hidden="true"
                  >
                    <Activity size={18} />
                  </span>
                  <div>
                    <p className="font-sans text-sm font-semibold text-stage-chalk">{engineLabel}</p>
                    <p className="mt-0.5 font-mono text-[11px] text-muted-chalk">
                      Model · {model ?? "—"}
                    </p>
                  </div>
                </div>
                <span className="font-mono text-[11px] text-muted-chalk">
                  {telemetry.length} sampled {telemetry.length === 1 ? "turn" : "turns"}
                </span>
              </div>
            </div>

            <Metric label="P50 latency" value={`${summary.p50LatencyMs} ms`} />
            <Metric
              label="First-pass schema rate"
              value={telemetry.length > 0 ? `${summary.firstPassSchemaRate.toFixed(1)}%` : "—"}
            />
            <Metric label="Continuity Guard violations" value={String(summary.totalViolations)} />
            <Metric label="Total tokens" value={summary.usage.totalTokens.toLocaleString("en-US")} />
            <Metric
              label="KV Cache Hit Rate"
              value={telemetry.length > 0 ? `${summary.cacheHitRate.toFixed(1)}%` : "—"}
            />
            <Metric
              label="Reasoning Tokens"
              value={summary.usage.reasoningTokens.toLocaleString("en-US")}
            />
          </dl>

          <dl className="mt-3 grid gap-3 border border-stage-line bg-stage-surface p-4 sm:grid-cols-3" aria-label="Token usage">
            <TokenMetric label="Prompt tokens" value={summary.usage.promptTokens} />
            <TokenMetric label="Completion tokens" value={summary.usage.completionTokens} />
            <TokenMetric label="Total tokens" value={summary.usage.totalTokens} />
          </dl>

          <TurnTelemetryTimeline entries={effectiveTurnLog} />

          <section className="mt-6 border border-stage-line bg-stage-surface">
            <div className="flex flex-wrap gap-2 border-b border-stage-line p-3" role="tablist" aria-label="Inspector views">
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "beat"}
                onClick={() => setRequestedTab("beat")}
                className={`border px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-spot ${
                  activeTab === "beat"
                    ? "border-amber-spot text-amber-spot"
                    : "border-stage-line text-muted-chalk hover:text-stage-chalk"
                }`}
              >
                Sanitized StageBeat
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "proofs"}
                onClick={() => setRequestedTab("proofs")}
                className={`border px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-spot ${
                  activeTab === "proofs"
                    ? "border-amber-spot text-amber-spot"
                    : "border-stage-line text-muted-chalk hover:text-stage-chalk"
                }`}
              >
                Formal Proofs
              </button>
              {verdict && (
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === "truth"}
                  onClick={() => setRequestedTab("truth")}
                  className={`border px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-spot ${
                    activeTab === "truth"
                      ? "border-crimson-seal text-crimson-seal"
                      : "border-stage-line text-muted-chalk hover:text-stage-chalk"
                  }`}
                >
                  Director&apos;s Cut
                </button>
              )}
            </div>

            <div role="tabpanel" hidden={activeTab !== "beat"} className="p-4 sm:p-5">
              <div className="mb-3 flex items-center gap-2 text-xs text-muted-chalk">
                <Fingerprint size={14} aria-hidden="true" />
                Client-safe fields only · unknown keys stripped
              </div>
              <pre
                data-inspector-json="stage-beat"
                className="max-h-[42vh] overflow-auto border border-stage-line bg-[#0D1016] p-4 font-mono text-[11px] leading-relaxed text-stage-chalk/90"
              >
                {JSON.stringify(sanitizedBeat, null, 2)}
              </pre>
            </div>

            <FormalProofsPanel hidden={activeTab !== "proofs"} />

            {verdict && (
              <div
                role="tabpanel"
                hidden={activeTab !== "truth"}
                data-director-cut="true"
                className="border-t border-crimson-seal/30 p-4 sm:p-5"
              >
                <p className="font-mono text-[11px] text-crimson-seal">Post-verdict reveal</p>
                <pre className="mt-3 max-h-[42vh] overflow-auto border border-crimson-seal/30 bg-[#0D1016] p-4 font-mono text-[11px] leading-relaxed text-stage-chalk/90">
                  {JSON.stringify(verdict.hiddenTruth, null, 2)}
                </pre>
              </div>
            )}
          </section>
        </div>
      </section>
    </div>
  );
}

function TurnTelemetryTimeline({ entries }: { entries: readonly DirectorTurnTelemetryEntry[] }) {
  return (
    <section
      aria-labelledby="turn-telemetry-heading"
      data-turn-telemetry="true"
      className="mt-6 border border-stage-line bg-stage-surface"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stage-line px-4 py-3 sm:px-5">
        <h3 id="turn-telemetry-heading" className="font-serif text-xl text-stage-chalk">
          Turn-by-Turn Telemetry
        </h3>
        <span className="font-mono text-[10px] text-muted-chalk">
          {entries.length} {entries.length === 1 ? "turn" : "turns"}
        </span>
      </div>
      {entries.length === 0 ? (
        <p className="px-4 py-5 text-sm text-muted-chalk sm:px-5">No turns recorded yet.</p>
      ) : (
        <ol className="divide-y divide-stage-line">
          {entries.map((entry) => (
            <li key={entry.turn} data-turn-log-entry={entry.turn} className="px-4 py-4 sm:px-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs text-amber-spot">
                    Turn {String(entry.turn).padStart(2, "0")}
                  </span>
                  <span
                    className={`border px-2 py-0.5 font-mono text-[10px] ${
                      entry.repaired
                        ? "border-crimson-seal/50 text-crimson-seal"
                        : "border-stage-line text-muted-chalk"
                    }`}
                  >
                    {entry.repaired ? "Repaired" : "First pass"}
                  </span>
                </div>
                <span className="font-mono text-[10px] text-muted-chalk">
                  Prompt {entry.promptTokens.toLocaleString("en-US")} · Cached{" "}
                  {entry.cachedTokens.toLocaleString("en-US")}
                </span>
              </div>
              <dl className="mt-3 grid grid-cols-3 gap-3">
                <div>
                  <dt className="font-mono text-[10px] text-muted-chalk">Latency</dt>
                  <dd className="mt-1 font-mono text-sm text-stage-chalk">{entry.latencyMs} ms</dd>
                </div>
                <div>
                  <dt className="font-mono text-[10px] text-muted-chalk">KV cache</dt>
                  <dd className="mt-1 font-mono text-sm text-stage-chalk">
                    {entry.cacheHitRate.toFixed(1)}%
                  </dd>
                </div>
                <div>
                  <dt className="font-mono text-[10px] text-muted-chalk">Reasoning</dt>
                  <dd className="mt-1 font-mono text-sm text-stage-chalk">
                    {entry.reasoningTokens.toLocaleString("en-US")} tok
                  </dd>
                </div>
              </dl>
              {entry.violations.length > 0 && (
                <div
                  data-guard-violations={entry.violations.length}
                  className="mt-3 border-l-2 border-crimson-seal bg-crimson-seal/5 p-3"
                >
                  <p className="font-mono text-[10px] text-crimson-seal">
                    Guard violations · {entry.violations.length}
                  </p>
                  <ul className="mt-2 space-y-1 text-xs leading-relaxed text-stage-chalk/85">
                    {entry.violations.map((violation, index) => (
                      <li key={`${entry.turn}-${index}`}>{violation}</li>
                    ))}
                  </ul>
                </div>
              )}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

function FormalProofsPanel({ hidden }: { hidden: boolean }) {
  const proof = FORMAL_PROOF_SUMMARY;

  return (
    <div
      role="tabpanel"
      hidden={hidden}
      data-formal-proofs="true"
      className="border-t border-stage-line p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-mono text-[11px] text-amber-spot">Verification-first evidence</p>
          <h3 className="mt-1 font-serif text-2xl text-stage-chalk">Six engines, one safety core</h3>
        </div>
        <span className="border border-amber-spot/60 bg-amber-spot/10 px-3 py-1 font-mono text-[11px] text-amber-spot">
          6-engine verified
        </span>
      </div>
      <p className="mt-3 text-sm leading-relaxed text-muted-chalk">
        Machine report: {proof.report.verdict.toUpperCase()} · {proof.report.totalChecks} checks ·{" "}
        {proof.report.failedChecks} failures · generated {proof.report.timestamp.slice(0, 10)}
      </p>

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        {proof.engines.map((engine) => (
          <article key={engine.id} className="border border-stage-line bg-stage-ink/40 p-4">
            <div className="flex items-center justify-between gap-3">
              <h4 className="font-sans text-sm font-semibold text-stage-chalk">{engine.name}</h4>
              <span
                className={`font-mono text-[10px] ${
                  engine.status === "pass" ? "text-amber-spot" : "text-crimson-seal"
                }`}
              >
                {engine.status === "pass" ? "PASS" : "FAIL"}
              </span>
            </div>
            <p className="mt-2 font-mono text-[11px] leading-relaxed text-amber-spot">
              {engine.verdict}
              {engine.qualifier ? ` · ${engine.qualifier}` : ""}
            </p>
            <p className="mt-2 text-sm leading-relaxed text-muted-chalk">{engine.evidence}</p>
          </article>
        ))}
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border border-stage-line bg-stage-ink/40 p-4">
        <div>
          <p className="text-sm font-semibold text-stage-chalk">Mutation & reachability witnesses</p>
          <p className="mt-1 text-sm text-muted-chalk">
            Expected-failure checks prove the models can catch the original bugs and reach hardened states.
          </p>
        </div>
        <span className="border border-crimson-seal/60 px-3 py-1 font-mono text-xs text-crimson-seal">
          {proof.witnesses.label}
        </span>
      </div>

      <section className="mt-6" aria-labelledby="formal-cegis-heading">
        <h4 id="formal-cegis-heading" className="text-sm font-semibold text-stage-chalk">
          CEGIS counterexamples caught &amp; fixed
        </h4>
        <div className="mt-3 space-y-3">
          {proof.cegisCounterexamples.map((item) => (
            <article key={item.id} className="border-l-2 border-crimson-seal bg-crimson-seal/5 p-3">
              <p className="text-sm font-semibold text-stage-chalk">{item.title}</p>
              <p className="mt-1 text-sm leading-relaxed text-muted-chalk">{item.counterexample}</p>
              <p className="mt-2 text-sm leading-relaxed text-stage-chalk/85">
                <span className="text-amber-spot">Fix:</span> {item.fix}
              </p>
            </article>
          ))}
        </div>
      </section>

      <div className="mt-6 grid gap-5 lg:grid-cols-2">
        <section aria-labelledby="formal-assumptions-heading">
          <h4 id="formal-assumptions-heading" className="text-sm font-semibold text-stage-chalk">
            Assumptions
          </h4>
          <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-relaxed text-muted-chalk">
            {proof.assumptions.map((assumption) => (
              <li key={assumption}>{assumption}</li>
            ))}
          </ul>
        </section>
        <section aria-labelledby="formal-boundaries-heading">
          <h4 id="formal-boundaries-heading" className="text-sm font-semibold text-stage-chalk">
            Unverified boundaries
          </h4>
          <div className="mt-3 space-y-3">
            {proof.unverifiedBoundaries.map((boundary) => (
              <article key={boundary.title} className="border-l border-stage-line pl-3">
                <p className="text-sm font-semibold text-stage-chalk/90">{boundary.title}</p>
                <p className="mt-1 text-sm leading-relaxed text-muted-chalk">{boundary.detail}</p>
              </article>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="border border-stage-line bg-stage-surface p-4">
      <dt className="font-mono text-[10px] text-muted-chalk">{label}</dt>
      <dd className="mt-2 font-serif text-2xl text-stage-chalk">{value}</dd>
    </div>
  );
}

function TokenMetric({ label, value }: { label: string; value: number }) {
  return (
    <div>
      <dt className="font-mono text-[10px] text-muted-chalk">{label}</dt>
      <dd className="mt-1 font-mono text-lg text-stage-chalk">{value.toLocaleString("en-US")}</dd>
    </div>
  );
}
