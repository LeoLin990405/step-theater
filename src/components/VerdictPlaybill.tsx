"use client";

import type { AccusationResult, PublicCaseView } from "../lib/schema";

interface VerdictPlaybillProps {
  verdict: AccusationResult;
  caseView: PublicCaseView;
  onReplay: () => void;
  onHome: () => void;
}

const OUTCOME_LABELS: Record<AccusationResult["outcome"], string> = {
  solved: "Solved",
  partial: "Partial",
  cold_case: "Cold case",
};

export function VerdictPlaybill({ verdict, caseView, onReplay, onHome }: VerdictPlaybillProps) {
  const culprit = caseView.suspects.find((suspect) => suspect.id === verdict.culpritId);
  const contradictionTitle = (clueId: string) =>
    caseView.clues.find((clue) => clue.id === clueId)?.title ?? "Undiscovered clue";

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-stage-ink/92 p-4 sm:p-8" role="dialog" aria-modal="true" aria-labelledby="verdict-title">
      <article
        data-verdict-layout="balanced"
        className="mx-auto my-6 max-w-5xl border border-amber-spot/60 bg-dossier-paper p-6 text-dossier-ink shadow-[0_30px_90px_rgba(0,0,0,.55)] sm:p-10"
      >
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

        <div className="mt-8 border-t border-dossier-ink/25 pt-6">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="font-serif text-2xl">Contradiction breakdown</h3>
            <p className="font-mono text-xs text-dossier-ink/60">
              {verdict.coveredContradictionIds.length} of {verdict.hiddenTruth.keyContradictions.length} pinned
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

        <div className="mt-9 flex flex-wrap justify-end gap-3 border-t border-dossier-ink/25 pt-6">
          <button
            type="button"
            onClick={onHome}
            className="border border-dossier-ink/40 px-4 py-2 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-dossier-ink"
          >
            Return to playbill
          </button>
          <button
            type="button"
            onClick={onReplay}
            className="bg-dossier-ink px-5 py-2 text-sm font-medium text-dossier-paper focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-crimson-seal"
          >
            Replay this case
          </button>
        </div>
      </article>
    </div>
  );
}
