"use client";

import { useEffect, useId, useRef } from "react";
import { getVerifiedContradictionLinks } from "./DeductionBoard";
import { SuspectPortrait } from "./SuspectPortrait";
import type { PublicCaseView, SessionLedger } from "../lib/schema";
import type { HypothesisLink } from "../lib/storage";

interface SuspectDossierModalProps {
  open: boolean;
  caseView: PublicCaseView;
  ledger: SessionLedger;
  suspectId?: string;
  hypothesisLinks: HypothesisLink[];
  onAddress: (suspectId: string) => void;
  onClose: () => void;
}

export function SuspectDossierModal({
  open,
  caseView,
  ledger,
  suspectId,
  hypothesisLinks,
  onAddress,
  onClose,
}: SuspectDossierModalProps) {
  const titleId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLElement>(null);
  const onCloseRef = useRef(onClose);
  const suspect = caseView.suspects.find((candidate) => candidate.id === suspectId);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!open || !suspectId) return;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    closeRef.current?.focus();

    function handleKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        onCloseRef.current();
        return;
      }
      if (event.key !== "Tab") return;

      const focusable = Array.from(
        dialogRef.current?.querySelectorAll<HTMLElement>(
          'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ) ?? [],
      );
      const first = focusable[0];
      const last = focusable.at(-1);
      if (!first || !last) return;

      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    window.addEventListener("keydown", handleKey);
    return () => {
      window.removeEventListener("keydown", handleKey);
      opener?.focus();
    };
  }, [open, suspectId]);

  if (!open || !suspect) return null;

  const composure = ledger.suspectComposure[suspect.id] ?? suspect.initialComposure;
  const statements = ledger.statements
    .filter((statement) => statement.suspectId === suspect.id)
    .sort((left, right) => left.turn - right.turn);
  const verified = getVerifiedContradictionLinks(caseView, ledger).filter(
    (link) => link.suspectId === suspect.id,
  );
  const hypotheses = hypothesisLinks.filter((link) => link.suspectId === suspect.id);
  const clueName = (clueId: string) =>
    caseView.clues.find((clue) => clue.id === clueId)?.title ?? "Uncovered clue";

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-stage-ink/90 p-3 sm:p-6"
      role="presentation"
      onClick={onClose}
    >
      <section
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        data-suspect-dossier={suspect.id}
        className="max-h-[92dvh] w-full max-w-4xl overflow-y-auto border border-stage-line bg-stage-surface shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <header className="flex items-start justify-between gap-4 border-b border-stage-line px-5 py-4 sm:px-7">
          <div>
            <p className="font-mono text-[11px] text-muted-chalk">{caseView.title}</p>
            <h2 id={titleId} className="mt-1 font-serif text-3xl text-stage-chalk">
              Suspect dossier
            </h2>
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            className="border border-stage-line px-3 py-1.5 text-sm text-stage-chalk focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-spot"
          >
            Close
          </button>
        </header>

        <div className="grid gap-6 p-5 sm:p-7 md:grid-cols-[240px_minmax(0,1fr)]">
          <div>
            <SuspectPortrait
              seed={suspect.portraitSeed}
              name={suspect.name}
              composure={composure}
              size="md"
            />
            <div className="mt-4">
              <div className="flex items-center justify-between gap-3 text-xs text-muted-chalk">
                <span>Composure</span>
                <span className="font-mono">{composure}%</span>
              </div>
              <div className="mt-2 h-1.5 bg-stage-line">
                <div
                  className="h-full bg-amber-spot transition-[width] duration-500"
                  style={{ width: `${composure}%` }}
                />
              </div>
            </div>
            <button
              type="button"
              onClick={() => onAddress(suspect.id)}
              className="mt-5 w-full bg-amber-spot px-4 py-2.5 text-sm font-medium text-stage-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stage-chalk"
            >
              Address on stage
            </button>
          </div>

          <div className="min-w-0 space-y-6">
            <section aria-labelledby={`${titleId}-identity`}>
              <h3 id={`${titleId}-identity`} className="font-serif text-2xl text-stage-chalk">
                {suspect.name}
              </h3>
              <p className="mt-1 text-sm text-amber-spot">{suspect.role}</p>
              <h4 className="mt-5 text-sm font-semibold text-stage-chalk">Public alibi</h4>
              <p className="mt-2 font-serif text-lg leading-relaxed text-stage-chalk/85">
                {suspect.publicAlibi}
              </p>
            </section>

            <section aria-labelledby={`${titleId}-statements`}>
              <h4 id={`${titleId}-statements`} className="text-sm font-semibold text-stage-chalk">
                Pinned statements
              </h4>
              <div className="mt-3 space-y-3">
                {statements.length === 0 ? (
                  <p className="text-sm text-muted-chalk">No statements have been pinned yet.</p>
                ) : (
                  statements.map((statement, index) => (
                    <blockquote
                      key={`${statement.turn}-${statement.suspectId}-${index}`}
                      className="border-l-2 border-stage-line pl-4"
                    >
                      <p className="font-serif text-lg leading-relaxed text-stage-chalk">
                        “{statement.quote}”
                      </p>
                      <footer className="mt-1 font-mono text-[11px] text-muted-chalk">
                        Turn {String(statement.turn).padStart(2, "0")}
                      </footer>
                    </blockquote>
                  ))
                )}
              </div>
            </section>

            <section aria-labelledby={`${titleId}-verified`}>
              <h4 id={`${titleId}-verified`} className="text-sm font-semibold text-stage-chalk">
                Verified contradictions
              </h4>
              <div className="mt-3 space-y-3">
                {verified.length === 0 ? (
                  <p className="text-sm text-muted-chalk">No verified contradictions involve this suspect.</p>
                ) : (
                  verified.map((link) => (
                    <article
                      key={link.contradictionId}
                      data-dossier-verified={link.contradictionId}
                      className="border-l-4 border-crimson-seal bg-crimson-seal/10 p-3"
                    >
                      <p className="text-sm font-semibold text-stage-chalk">{clueName(link.clueId)}</p>
                      <p className="mt-1 text-sm leading-relaxed text-stage-chalk/80">{link.explanation}</p>
                    </article>
                  ))
                )}
              </div>
            </section>

            <section aria-labelledby={`${titleId}-hypotheses`}>
              <h4 id={`${titleId}-hypotheses`} className="text-sm font-semibold text-stage-chalk">
                Amber hypotheses
              </h4>
              <div className="mt-3 space-y-2">
                {hypotheses.length === 0 ? (
                  <p className="text-sm text-muted-chalk">No amber hypotheses involve this suspect.</p>
                ) : (
                  hypotheses.map((link) => (
                    <div
                      key={`${link.suspectId}:${link.clueId}`}
                      data-dossier-hypothesis={link.clueId}
                      className="border border-amber-spot/45 bg-amber-spot/5 px-3 py-2 text-sm text-stage-chalk"
                    >
                      {clueName(link.clueId)}
                    </div>
                  ))
                )}
              </div>
            </section>
          </div>
        </div>
      </section>
    </div>
  );
}
