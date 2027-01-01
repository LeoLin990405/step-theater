"use client";

import { useEffect, useId, useRef } from "react";
import { X } from "lucide-react";

const GUIDE_STEPS = [
  {
    title: "Question & pin evidence",
    body: "Address a suspect, ask a question, then select an ivory clue to present on stage.",
  },
  {
    title: "Catch lies & solve mechanisms",
    body: "Challenge pinned statements, expose contradictions, and crack the inline puzzle to unlock its reward.",
  },
  {
    title: "Open the red-string board",
    body: "Connect suspects to clues, review the pattern, then make your final accusation.",
  },
] as const;

export function JudgeGuideModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    closeRef.current?.focus();

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key !== "Tab") return;
      const focusable = dialogRef.current?.querySelectorAll<HTMLElement>(
        'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
      );
      if (!focusable || focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      opener?.focus();
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-stage-ink/88 p-4"
      role="presentation"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        data-judge-guide="true"
        className="max-h-[92dvh] w-full max-w-3xl overflow-y-auto border border-stage-line bg-stage-surface p-5 shadow-2xl sm:p-7"
        onClick={(event) => event.stopPropagation()}
      >
        <header className="flex items-start justify-between gap-4 border-b border-stage-line pb-5">
          <div>
            <p className="font-mono text-[11px] text-amber-spot">Judge&apos;s quick guide</p>
            <h2 id={titleId} className="mt-1 font-serif text-3xl text-stage-chalk">
              How to play
            </h2>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted-chalk">
              Three moves from opening scene to final accusation.
            </p>
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Close how to play guide"
            className="border border-stage-line p-2 text-muted-chalk hover:text-stage-chalk focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-spot"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </header>

        <ol className="mt-6 grid gap-4 sm:grid-cols-3">
          {GUIDE_STEPS.map((step, index) => (
            <li key={step.title} className="border border-stage-line bg-stage-ink/40 p-4">
              <span className="flex h-9 w-9 items-center justify-center border border-amber-spot font-serif text-xl text-amber-spot">
                {index + 1}
              </span>
              <h3 className="mt-4 font-serif text-xl leading-tight text-stage-chalk">{step.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-chalk">{step.body}</p>
            </li>
          ))}
        </ol>

        <aside className="mt-5 border-l-2 border-amber-spot bg-amber-spot/5 p-4 text-sm leading-relaxed text-stage-chalk/85">
          <p>
            <strong className="text-amber-spot">Inspector tip:</strong> press <kbd className="border border-stage-line px-1.5 py-0.5 font-mono text-xs">B</kbd>{" "}
            for the red-string board and <kbd className="border border-stage-line px-1.5 py-0.5 font-mono text-xs">I</kbd>{" "}
            for the Step 5 Director Inspector and its <strong>Formal Proofs</strong> tab, then choose{" "}
            <strong>Accuse</strong> when the evidence aligns.
          </p>
        </aside>

        <footer className="mt-6 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="bg-amber-spot px-5 py-2.5 text-sm font-medium text-stage-ink hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stage-chalk"
          >
            Got it
          </button>
        </footer>
      </div>
    </div>
  );
}
