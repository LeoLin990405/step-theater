"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { computeCaseReadiness } from "../lib/case-readiness";
import type { PublicCaseView, SessionLedger } from "../lib/schema";
import type { AccusationInput } from "../lib/stepfun-prompts";
import type { HypothesisLink } from "../lib/storage";
import { useModalFocus } from "../lib/use-modal-focus";

interface AccusationModalProps {
  open: boolean;
  caseView: PublicCaseView;
  ledger?: SessionLedger;
  hypothesisLinks?: readonly HypothesisLink[];
  disabled?: boolean;
  onClose: () => void;
  onSubmit: (accusation: AccusationInput) => Promise<void>;
}

export function AccusationModal({
  open,
  caseView,
  ledger,
  hypothesisLinks = [],
  disabled = false,
  onClose,
  onSubmit,
}: AccusationModalProps) {
  const [suspectId, setSuspectId] = useState(caseView.suspects[0]?.id ?? "");
  const [clueIds, setClueIds] = useState<string[]>([]);
  const [motive, setMotive] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    setSuspectId((current) =>
      caseView.suspects.some((suspect) => suspect.id === current)
        ? current
        : (caseView.suspects[0]?.id ?? ""),
    );
    setClueIds((current) =>
      current.filter((clueId) => caseView.clues.some((clue) => clue.id === clueId)),
    );
    setError(null);
  }, [open, caseView.id, caseView.suspects, caseView.clues]);

  useModalFocus(open, dialogRef, onClose, {
    disabled: loading || disabled,
    initialFocusRef: closeRef,
  });

  if (!open) return null;

  const readiness = ledger ? computeCaseReadiness(caseView, ledger, hypothesisLinks) : null;
  const pinnedForSuspect = hypothesisLinks
    .filter((link) => link.suspectId === suspectId && caseView.clues.some((c) => c.id === link.clueId))
    .map((link) => link.clueId);

  function attachPinnedClues() {
    if (pinnedForSuspect.length === 0) return;
    setClueIds((current) => [...new Set([...current, ...pinnedForSuspect])]);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading || disabled) return;
    if (!suspectId || motive.trim().length === 0) {
      setError("Choose a suspect and state the motive.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      await onSubmit({ suspectId, clueIds, motive: motive.trim() });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "The accusation could not be recorded.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-stage-ink/85 p-4" role="presentation">
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="accusation-title"
        className="max-h-[92vh] w-full max-w-2xl overflow-y-auto border border-stage-line bg-stage-surface p-5 shadow-2xl sm:p-7"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="font-mono text-xs text-crimson-seal">Final accusation</p>
            <h2 id="accusation-title" className="mt-1 font-serif text-3xl text-stage-chalk">
              Name the culprit
            </h2>
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            disabled={loading}
            className="border border-stage-line px-3 py-1.5 text-sm text-muted-chalk hover:text-stage-chalk focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-spot"
          >
            Close
          </button>
        </div>

        {readiness && (
          <section
            aria-label="Case readiness check"
            data-case-readiness={readiness.tier}
            className={`mt-5 border px-4 py-3 ${
              readiness.tier === "ready"
                ? "border-amber-spot/50 bg-amber-spot/10"
                : readiness.tier === "building"
                  ? "border-stage-line bg-stage-ink/70"
                  : "border-crimson-seal/50 bg-crimson-seal/10"
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="font-mono text-[11px] uppercase tracking-wider text-muted-chalk">
                  Dossier readiness
                </span>
                <span
                  className={`font-mono text-xs font-semibold ${
                    readiness.tier === "ready"
                      ? "text-amber-spot"
                      : readiness.tier === "thin"
                        ? "text-crimson-seal"
                        : "text-stage-chalk"
                  }`}
                >
                  {readiness.label}
                </span>
              </div>
              <span className="font-mono text-xs text-muted-chalk">
                {readiness.unlockedClueCount} clues · {readiness.verifiedContradictionCount} contradictions ·{" "}
                {readiness.puzzleSolved ? "mechanism solved" : "mechanism locked"}
              </span>
            </div>
            <ul className="mt-2 space-y-1 text-xs leading-relaxed text-muted-chalk">
              {readiness.advisories.map((advisory) => (
                <li key={advisory}>• {advisory}</li>
              ))}
            </ul>
          </section>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-6">
          <fieldset>
            <legend className="text-sm font-semibold text-stage-chalk">Suspect</legend>
            <div className="mt-3 grid gap-2 sm:grid-cols-3">
              {caseView.suspects.map((suspect) => (
                <label
                  key={suspect.id}
                  className={`cursor-pointer border p-3 text-sm focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-amber-spot ${
                    suspectId === suspect.id
                      ? "border-amber-spot bg-amber-spot/10 text-stage-chalk"
                      : "border-stage-line text-muted-chalk"
                  }`}
                >
                  <input
                    type="radio"
                    name="suspect"
                    value={suspect.id}
                    checked={suspectId === suspect.id}
                    onChange={() => setSuspectId(suspect.id)}
                    className="mr-2 accent-[var(--amber-spot)]"
                  />
                  {suspect.name}
                </label>
              ))}
            </div>
          </fieldset>

          <fieldset>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <legend className="text-sm font-semibold text-stage-chalk">Supporting clues</legend>
              {pinnedForSuspect.length > 0 && (
                <button
                  type="button"
                  onClick={attachPinnedClues}
                  className="border border-amber-spot/60 px-2.5 py-1 font-mono text-[11px] text-amber-spot hover:bg-amber-spot/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-spot"
                >
                  Attach {pinnedForSuspect.length} board-pinned{" "}
                  {pinnedForSuspect.length === 1 ? "clue" : "clues"}
                </button>
              )}
            </div>
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              {caseView.clues.map((clue) => (
                <label key={clue.id} className="flex cursor-pointer items-start gap-2 border border-stage-line p-3 text-sm text-stage-chalk focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-amber-spot">
                  <input
                    type="checkbox"
                    checked={clueIds.includes(clue.id)}
                    onChange={() =>
                      setClueIds((current) =>
                        current.includes(clue.id)
                          ? current.filter((item) => item !== clue.id)
                          : [...current, clue.id],
                      )
                    }
                    className="mt-0.5 accent-[var(--amber-spot)]"
                  />
                  {clue.title}
                </label>
              ))}
            </div>
          </fieldset>

          <div>
            <label htmlFor="accusation-motive" className="text-sm font-semibold text-stage-chalk">
              Motive
            </label>
            <textarea
              id="accusation-motive"
              value={motive}
              onChange={(event) => setMotive(event.target.value)}
              maxLength={500}
              rows={3}
              required
              placeholder="Why did they do it?"
              className="mt-2 w-full resize-y border border-stage-line bg-stage-ink px-3 py-2 text-sm text-stage-chalk placeholder:text-muted-chalk/70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-spot"
            />
          </div>

          {error && <p role="alert" className="text-sm text-crimson-seal">{error}</p>}
          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              className="border border-stage-line px-4 py-2 text-sm text-stage-chalk focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-spot"
            >
              Keep investigating
            </button>
            <button
              type="submit"
              disabled={loading || disabled}
              className="bg-crimson-seal px-5 py-2 text-sm font-medium text-stage-chalk disabled:cursor-wait disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stage-chalk"
            >
              {loading ? "Grading..." : "Make accusation"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
