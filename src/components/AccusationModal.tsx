"use client";

import { useRef, useState, type FormEvent } from "react";
import type { PublicCaseView } from "../lib/schema";
import type { AccusationInput } from "../lib/stepfun-prompts";
import { useModalFocus } from "../lib/use-modal-focus";

interface AccusationModalProps {
  open: boolean;
  caseView: PublicCaseView;
  disabled?: boolean;
  onClose: () => void;
  onSubmit: (accusation: AccusationInput) => Promise<void>;
}

export function AccusationModal({
  open,
  caseView,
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

  useModalFocus(open, dialogRef, onClose, {
    disabled: loading || disabled,
    initialFocusRef: closeRef,
  });

  if (!open) return null;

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
            <legend className="text-sm font-semibold text-stage-chalk">Supporting clues</legend>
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
