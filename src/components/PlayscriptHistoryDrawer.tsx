"use client";

import { useEffect, useId, useRef } from "react";
import type { SessionLedger } from "../lib/schema";

interface PlayscriptHistoryDrawerProps {
  open: boolean;
  history: SessionLedger["history"];
  caseTitle: string;
  onClose: () => void;
}

export function PlayscriptHistoryDrawer({
  open,
  history,
  caseTitle,
  onClose,
}: PlayscriptHistoryDrawerProps) {
  const titleId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    closeRef.current?.focus();
    function handleKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-stage-ink/80"
      role="presentation"
      onClick={onClose}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        data-playscript-history="true"
        className="h-full w-full max-w-2xl overflow-y-auto border-l border-dossier-ink/30 bg-dossier-paper text-dossier-ink shadow-[-24px_0_80px_rgba(0,0,0,.45)]"
        onClick={(event) => event.stopPropagation()}
      >
        <header className="sticky top-0 z-10 border-b border-dossier-ink/25 bg-dossier-paper/95 px-5 py-4 backdrop-blur sm:px-8">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="font-mono text-xs text-dossier-ink/55">Prompt book · {caseTitle}</p>
              <h2 id={titleId} className="mt-1 font-serif text-3xl">
                Playscript history
              </h2>
            </div>
            <button
              ref={closeRef}
              type="button"
              onClick={onClose}
              className="border border-dossier-ink/35 px-3 py-1.5 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-dossier-ink"
            >
              Close
            </button>
          </div>
        </header>

        <ol className="px-5 py-6 sm:px-8 sm:py-8">
          {history.map((entry, index) => {
            const contradiction = entry.beat.contradictionVerified;
            return (
              <li
                key={`${entry.turn}-${index}`}
                className={`relative border-l py-1 pl-5 sm:pl-7 ${
                  contradiction ? "border-crimson-seal" : "border-dossier-ink/20"
                }`}
              >
                <span
                  className={`absolute -left-[5px] top-2 h-2.5 w-2.5 rounded-full ${
                    contradiction ? "bg-crimson-seal" : "bg-dossier-ink/35"
                  }`}
                  aria-hidden="true"
                />
                <div className="flex flex-wrap items-baseline justify-between gap-2 font-mono text-[11px] text-dossier-ink/55">
                  <span>Turn {String(entry.turn).padStart(2, "0")}</span>
                  <span>{entry.playerAction}</span>
                </div>
                <p className="mt-3 max-w-[66ch] font-serif text-base italic leading-relaxed text-dossier-ink/65">
                  {entry.beat.stageDirection}
                </p>
                <div className="mt-4 max-w-[66ch]">
                  <p className="font-sans text-sm font-semibold text-dossier-ink">
                    {entry.beat.speakerName}
                  </p>
                  <p className="mt-1 font-serif text-xl leading-[1.55] text-dossier-ink">
                    “{entry.beat.dialogue}”
                  </p>
                </div>
                {contradiction && (
                  <div
                    data-contradiction-beat={contradiction.contradictionId}
                    className="mt-4 border border-crimson-seal/50 bg-crimson-seal/8 p-3"
                  >
                    <p className="font-serif text-lg font-semibold text-crimson-seal">
                      Contradiction verified
                    </p>
                    <p className="mt-1 text-sm leading-relaxed text-dossier-ink/80">
                      {contradiction.explanation}
                    </p>
                  </div>
                )}
                {index < history.length - 1 && <div className="h-8" />}
              </li>
            );
          })}
        </ol>
      </section>
    </div>
  );
}
