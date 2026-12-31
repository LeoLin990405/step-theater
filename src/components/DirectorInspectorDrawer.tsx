"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Activity, Fingerprint, X } from "lucide-react";
import {
  summarizeTelemetry,
  type TurnTelemetry,
} from "../lib/director-telemetry";
import { StageBeatSchema, type SessionLedger, type StageBeat } from "../lib/schema";

interface DirectorInspectorDrawerProps {
  open: boolean;
  telemetry: readonly TurnTelemetry[];
  currentBeat: StageBeat;
  verdict: SessionLedger["verdict"];
  onClose: () => void;
  runtime?: { engine: "mock" | "step5"; model: string };
}

type InspectorTab = "beat" | "truth";

export function DirectorInspectorDrawer({
  open,
  telemetry,
  currentBeat,
  verdict,
  onClose,
  runtime,
}: DirectorInspectorDrawerProps) {
  const titleId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);
  const [requestedTab, setRequestedTab] = useState<InspectorTab>("beat");
  const summary = summarizeTelemetry(telemetry);
  const engine = summary.engine ?? runtime?.engine;
  const model = summary.model ?? runtime?.model;
  const activeTab: InspectorTab = verdict && requestedTab === "truth" ? "truth" : "beat";
  const sanitizedBeat = StageBeatSchema.parse(currentBeat);

  useEffect(() => {
    if (!open) return;
    closeRef.current?.focus();
    setRequestedTab("beat");
    function handleKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [open, onClose]);

  if (!open) return null;

  const engineLabel =
    engine === "step5" ? "Live · Step 5" : engine === "mock" ? "Offline Demo" : "Awaiting first turn";

  return (
    <div
      className="fixed inset-0 z-[60] flex justify-end bg-stage-ink/82 backdrop-blur-[2px]"
      role="presentation"
      onClick={onClose}
    >
      <section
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
          </dl>

          <dl className="mt-3 grid gap-3 border border-stage-line bg-stage-surface p-4 sm:grid-cols-3" aria-label="Token usage">
            <TokenMetric label="Prompt tokens" value={summary.usage.promptTokens} />
            <TokenMetric label="Completion tokens" value={summary.usage.completionTokens} />
            <TokenMetric label="Total tokens" value={summary.usage.totalTokens} />
          </dl>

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
