"use client";

import { useEffect, useRef, useState } from "react";
import { buildClimaxTimeline, formatJudgeSessionMarkdown } from "../lib/case-export";
import type { DirectorTurnTelemetryEntry, TurnTelemetry } from "../lib/director-telemetry";
import type { AccusationResult, PublicCaseView, SessionLedger } from "../lib/schema";
import { useModalFocus } from "../lib/use-modal-focus";
import { formatVerdictScorecard, renderVerdictPlaybillSvg } from "../lib/verdict-scorecard";

const SEALED_MODAL_NOOP = () => {};

interface VerdictPlaybillProps {
  verdict: AccusationResult;
  caseView: PublicCaseView;
  ledger?: SessionLedger;
  telemetry?: readonly TurnTelemetry[];
  turnLog?: readonly DirectorTurnTelemetryEntry[];
  turnCount: number;
  saveWarning?: string | null;
  replayError?: string | null;
  sessionRemoved?: boolean;
  saveCopyError?: string | null;
  onSaveAsCopy?: () => void;
  onRetrySave?: () => void;
  onReplay: () => void;
  onHome: () => void;
}

const OUTCOME_LABELS: Record<AccusationResult["outcome"], string> = {
  solved: "Solved",
  partial: "Partial",
  cold_case: "Cold case",
};

export function VerdictPlaybill({
  verdict,
  caseView,
  ledger,
  telemetry = [],
  turnLog,
  turnCount,
  saveWarning,
  replayError,
  sessionRemoved = false,
  saveCopyError,
  onSaveAsCopy,
  onRetrySave,
  onReplay,
  onHome,
}: VerdictPlaybillProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const firstActionRef = useRef<HTMLButtonElement>(null);
  const retryButtonRef = useRef<HTMLButtonElement>(null);
  const saveCopyButtonRef = useRef<HTMLButtonElement>(null);
  const prevSaveWarningRef = useRef<string | null | undefined>(saveWarning);
  const prevSessionRemovedRef = useRef<boolean>(sessionRemoved);
  const [confirmLeaveUnsaved, setConfirmLeaveUnsaved] = useState(false);
  useModalFocus(true, dialogRef, SEALED_MODAL_NOOP);

  useEffect(() => {
    if (prevSaveWarningRef.current && !saveWarning) {
      setConfirmLeaveUnsaved(false);
      // Retry save succeeded (or switched to removed banner): keep focus inside the dialog (R3-09).
      (saveCopyButtonRef.current ?? firstActionRef.current ?? dialogRef.current)?.focus();
    }
    prevSaveWarningRef.current = saveWarning;
  }, [saveWarning]);

  useEffect(() => {
    if (!prevSessionRemovedRef.current && sessionRemoved) {
      setConfirmLeaveUnsaved(false);
      saveCopyButtonRef.current?.focus();
    }
    prevSessionRemovedRef.current = sessionRemoved;
  }, [sessionRemoved]);

  const culprit = caseView.suspects.find((suspect) => suspect.id === verdict.culpritId);
  const contradictionTitle = (clueId: string) =>
    caseView.clues.find((clue) => clue.id === clueId)?.title ?? "Undiscovered clue";
  const climaxMilestones = ledger ? buildClimaxTimeline(caseView, ledger) : [];
  const [exportMessage, setExportMessage] = useState<string | null>(null);

  async function copyScorecard() {
    try {
      await navigator.clipboard.writeText(formatVerdictScorecard(caseView, verdict, turnCount));
      setExportMessage("Scorecard copied.");
    } catch {
      setExportMessage("Clipboard access is unavailable in this browser.");
    }
  }

  function downloadPlaybill() {
    const blob = new Blob([renderVerdictPlaybillSvg(caseView, verdict, turnCount)], {
      type: "image/svg+xml;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    const slug = caseView.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    anchor.href = url;
    anchor.download = `${slug || "step-theater"}-verdict.svg`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
    setExportMessage("Playbill downloaded.");
  }

  async function exportJudgeDossier() {
    if (!ledger) return;
    const markdown = formatJudgeSessionMarkdown(caseView, ledger, telemetry, turnLog);
    const slug = caseView.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    try {
      const blob = new Blob([markdown], { type: "text/markdown;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `${slug || "step-theater"}-judge-dossier.md`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 0);
      setExportMessage("Judge Dossier (.md) exported.");
    } catch {
      try {
        await navigator.clipboard.writeText(markdown);
        setExportMessage("Judge Dossier copied to clipboard.");
      } catch {
        setExportMessage("Export is unavailable in this browser.");
      }
    }
  }

  return (
    <div
      ref={dialogRef}
      tabIndex={-1}
      className="fixed inset-0 z-50 overflow-y-auto bg-stage-ink/92 p-4 sm:p-8"
      role="dialog"
      aria-modal="true"
      aria-labelledby="verdict-title"
    >
      <article
        data-verdict-layout="balanced"
        className="mx-auto my-6 max-w-5xl border border-amber-spot/60 bg-dossier-paper p-6 text-dossier-ink shadow-[0_30px_90px_rgba(0,0,0,.55)] sm:p-10"
      >
        {sessionRemoved && (
          <div
            role="alert"
            data-verdict-session-removed="true"
            className="mb-6 space-y-2 border border-crimson-seal bg-crimson-seal/10 px-4 py-3 text-sm text-dossier-ink"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span>
                This session was removed in another tab. Writes to the deleted ID are disabled — save this complete verdict under a new session ID to keep it.
              </span>
              {onSaveAsCopy && (
                <button
                  ref={saveCopyButtonRef}
                  type="button"
                  onClick={onSaveAsCopy}
                  className="border border-crimson-seal bg-dossier-ink px-3 py-1.5 text-xs font-medium text-dossier-paper hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-crimson-seal"
                >
                  Save as new copy
                </button>
              )}
            </div>
            {saveCopyError && (
              <p className="text-xs font-medium text-crimson-seal">{saveCopyError}</p>
            )}
          </div>
        )}

        {saveWarning && !sessionRemoved && (
          <div
            role="alert"
            data-verdict-save-warning="true"
            className="mb-6 flex flex-wrap items-center justify-between gap-3 border border-crimson-seal bg-crimson-seal/10 px-4 py-3 text-sm text-dossier-ink"
          >
            <span>{saveWarning}</span>
            {onRetrySave && (
              <button
                ref={retryButtonRef}
                type="button"
                onClick={onRetrySave}
                className="border border-crimson-seal bg-dossier-ink px-3 py-1.5 text-xs font-medium text-dossier-paper hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-crimson-seal"
              >
                Retry save
              </button>
            )}
          </div>
        )}
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-dossier-ink/25 pb-5">
          <div>
            <p className="font-mono text-xs text-dossier-ink/60">Verdict playbill</p>
            <h2 id="verdict-title" className="mt-2 font-serif text-4xl leading-tight sm:text-5xl">
              {OUTCOME_LABELS[verdict.outcome]}
            </h2>
            <p className="mt-2 font-serif text-xl">{caseView.title}</p>
          </div>
          <div className="border border-dossier-ink/30 px-4 py-3 text-center">
            <span className="block font-mono text-3xl">{verdict.score}</span>
            <span className="text-xs text-dossier-ink/60">Case score</span>
          </div>
        </div>

        <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1.45fr)_minmax(16rem,.75fr)] lg:items-start">
          <div>
            <h3 className="text-sm font-semibold">The truth</h3>
            <p className="mt-2 font-serif text-3xl leading-tight">{culprit?.name ?? "The culprit"}</p>
            <p
              data-verdict-explanation="wide"
              className="mt-3 max-w-[66ch] font-serif text-lg leading-[1.65] text-dossier-ink/85"
            >
              {verdict.explanation}
            </p>
          </div>
          <div className="border-l-2 border-crimson-seal pl-4 text-sm">
            <p className="font-semibold">{verdict.hiddenTruth.realMotive}</p>
            <p className="mt-2 leading-relaxed text-dossier-ink/75">{verdict.hiddenTruth.methodSummary}</p>
          </div>
        </div>

        {climaxMilestones.length > 0 && (
          <div data-climax-recap="true" className="mt-8 border-t border-dossier-ink/25 pt-6">
            <h3 className="font-serif text-2xl">Investigation arc</h3>
            <ol className="mt-4 space-y-2.5 border-l border-dossier-ink/30 pl-4">
              {climaxMilestones.map((milestone) => (
                <li key={milestone.id} className="text-sm">
                  <span className="font-mono text-[11px] text-dossier-ink/60">
                    {milestone.turn === null
                      ? "Turn —"
                      : `Turn ${String(milestone.turn).padStart(2, "0")}`}
                  </span>
                  <span className="mx-2 font-semibold text-dossier-ink">{milestone.label}</span>
                  <span className="text-dossier-ink/75">{milestone.detail}</span>
                </li>
              ))}
            </ol>
          </div>
        )}

        <div className="mt-8 border-t border-dossier-ink/25 pt-6">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="font-serif text-2xl">Contradiction breakdown</h3>
            <p className="font-mono text-xs text-dossier-ink/60">
              {verdict.coveredContradictionIds.length} of{" "}
              {verdict.coveredContradictionIds.length + verdict.missedContradictionIds.length} pinned
            </p>
          </div>
          <div className="mt-5 grid gap-6 sm:grid-cols-2">
          <section>
            <h3 className="text-sm font-semibold">Uncovered ({verdict.coveredContradictionIds.length})</h3>
            <ul className="mt-3 space-y-3">
              {verdict.coveredContradictionIds.map((id) => {
                const contradiction = verdict.hiddenTruth.keyContradictions.find((item) => item.id === id);
                return contradiction ? (
                  <li key={id} className="border-l-2 border-amber-spot pl-3 text-sm">
                    <p className="font-semibold">{contradictionTitle(contradiction.clueId)}</p>
                    <p className="mt-1 leading-relaxed text-dossier-ink/75">{contradiction.summary}</p>
                  </li>
                ) : null;
              })}
              {verdict.coveredContradictionIds.length === 0 && (
                <li className="text-sm text-dossier-ink/70">No contradictions were pinned to the culprit.</li>
              )}
            </ul>
          </section>
          <section>
            <h3 className="text-sm font-semibold">Missed ({verdict.missedContradictionIds.length})</h3>
            <ul className="mt-3 space-y-3">
              {verdict.missedContradictionIds.map((id) => {
                const contradiction = verdict.hiddenTruth.keyContradictions.find((item) => item.id === id);
                return contradiction ? (
                  <li key={id} className="border-l-2 border-crimson-seal pl-3 text-sm">
                    <p className="font-semibold">{contradictionTitle(contradiction.clueId)}</p>
                    <p className="mt-1 leading-relaxed text-dossier-ink/75">{contradiction.summary}</p>
                  </li>
                ) : null;
              })}
              {verdict.missedContradictionIds.length === 0 && (
                <li className="text-sm text-dossier-ink/70">Every contradiction was uncovered.</li>
              )}
            </ul>
          </section>
          </div>
        </div>

        <div className="mt-9 border-t border-dossier-ink/25 pt-6">
          {replayError && (
            <p role="alert" className="mb-4 text-sm text-crimson-seal">
              {replayError}
            </p>
          )}
          {saveWarning && !sessionRemoved && (
            <p className="mb-4 text-xs text-dossier-ink/75">
              Save your sealed verdict above before starting a replay or leaving so this outcome is not lost.
            </p>
          )}
          {confirmLeaveUnsaved && saveWarning && !sessionRemoved && (
            <div
              role="alert"
              data-leave-unsaved-guard="true"
              className="mb-4 flex flex-wrap items-center justify-between gap-3 border border-crimson-seal bg-crimson-seal/10 px-4 py-3 text-sm text-dossier-ink"
            >
              <span>
                Your sealed verdict for <strong>{caseView.title}</strong> is not saved yet. Leaving now will discard this verdict.
              </span>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setConfirmLeaveUnsaved(false);
                    retryButtonRef.current?.focus();
                  }}
                  className="bg-dossier-ink px-3 py-1.5 text-xs font-medium text-dossier-paper focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-dossier-ink"
                >
                  Stay and retry save
                </button>
                <button
                  type="button"
                  onClick={onHome}
                  className="border border-crimson-seal px-3 py-1.5 text-xs font-medium text-crimson-seal focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-crimson-seal"
                >
                  Discard unsaved verdict and leave
                </button>
              </div>
            </div>
          )}
          {exportMessage && (
            <p role="status" className="mb-4 text-sm text-dossier-ink/70">
              {exportMessage}
            </p>
          )}
          <div className="flex flex-wrap justify-end gap-3">
          {ledger && (
            <button
              ref={firstActionRef}
              type="button"
              onClick={() => void exportJudgeDossier()}
              className="border border-dossier-ink/40 px-4 py-2 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-dossier-ink"
            >
              Export Judge Dossier (.md)
            </button>
          )}
          <button
            ref={ledger ? undefined : firstActionRef}
            type="button"
            onClick={() => void copyScorecard()}
            className="border border-dossier-ink/40 px-4 py-2 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-dossier-ink"
          >
            Copy Scorecard
          </button>
          <button
            type="button"
            onClick={downloadPlaybill}
            className="border border-dossier-ink/40 px-4 py-2 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-dossier-ink"
          >
            Download Playbill (.svg)
          </button>
          <button
            type="button"
            onClick={() => {
              if (saveWarning && !sessionRemoved) {
                setConfirmLeaveUnsaved(true);
                return;
              }
              onHome();
            }}
            className="border border-dossier-ink/40 px-4 py-2 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-dossier-ink"
          >
            Return to playbill
          </button>
          <button
            type="button"
            onClick={onReplay}
            disabled={Boolean(saveWarning && !sessionRemoved)}
            className="bg-dossier-ink px-5 py-2 text-sm font-medium text-dossier-paper disabled:cursor-not-allowed disabled:opacity-45 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-crimson-seal"
          >
            Replay this case
          </button>
          </div>
        </div>
      </article>
    </div>
  );
}
