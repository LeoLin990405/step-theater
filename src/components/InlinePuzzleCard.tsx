"use client";

import { useId, useState, type FormEvent } from "react";
import type { PublicCaseView } from "../lib/schema";

interface InlinePuzzleCardProps {
  puzzle: PublicCaseView["puzzle"];
  solved?: boolean;
  disabled?: boolean;
  onSolve: (attempt: string) => Promise<{ solved: boolean; message: string }>;
}

interface RedactedDocumentInspectorProps {
  puzzle: PublicCaseView["puzzle"];
  uvOn: boolean;
  onToggleUv: () => void;
}

const BREAKERS = ["Main", "Vault", "East corridor"] as const;

export function RedactedDocumentInspector({
  puzzle,
  uvOn,
  onToggleUv,
}: RedactedDocumentInspectorProps) {
  const titleId = useId();
  const lines = puzzle.redactedLines ?? [];

  return (
    <div
      data-redacted-document="true"
      data-uv-active={uvOn ? "true" : "false"}
      className={`border p-4 transition-colors sm:p-5 ${
        uvOn
          ? "border-amber-spot bg-[#202019] text-[#F2ECE0] shadow-[0_0_28px_rgba(229,169,59,.14)]"
          : "border-dossier-ink/25 bg-dossier-paper text-dossier-ink"
      }`}
      aria-labelledby={titleId}
    >
      <div
        className={`flex flex-wrap items-center justify-between gap-3 border-b pb-3 ${
          uvOn ? "border-amber-spot/35" : "border-dossier-ink/20"
        }`}
      >
        <div>
          <p className={`font-mono text-[11px] ${uvOn ? "text-[#F5C563]" : "text-dossier-ink/55"}`}>
            Diplomatic manifest · restricted
          </p>
          <h3 id={titleId} className={`mt-1 font-serif text-xl ${uvOn ? "text-[#F2ECE0]" : "text-dossier-ink"}`}>
            Blacked-out carriage record
          </h3>
        </div>
        <button
          type="button"
          aria-pressed={uvOn}
          onClick={onToggleUv}
          className={`border px-3 py-2 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-spot ${
            uvOn
              ? "border-amber-spot bg-amber-spot text-stage-ink"
              : "border-dossier-ink/40 bg-transparent text-dossier-ink hover:bg-dossier-ink/5"
          }`}
        >
          UV lamp · {uvOn ? "On" : "Off"}
        </button>
      </div>

      <div className="mt-4 space-y-3">
        {lines.map((line, index) => (
          <div key={line.id} className="grid grid-cols-[1.75rem_minmax(0,1fr)] gap-x-3 gap-y-1">
            <span className={`pt-0.5 font-mono text-[11px] ${uvOn ? "text-[#D9CEB8]" : "text-dossier-ink/45"}`}>
              {String(index + 1).padStart(2, "0")}
            </span>
            <p className={`text-sm leading-relaxed ${uvOn ? "text-[#EAE4D7]" : "text-dossier-ink/80"}`}>{line.text}</p>
            <div className={`col-start-2 min-h-6 border-b pb-1 ${uvOn ? "border-amber-spot/30" : "border-dossier-ink/15"}`}>
              {uvOn ? (
                <span
                  data-uv-stamp={line.id}
                  className="inline-block -rotate-1 border border-amber-spot bg-[#2E2A1B] px-2 py-0.5 font-mono text-xs font-medium tracking-[0.12em] text-[#F5C563]"
                >
                  {line.hiddenStamp}
                </span>
              ) : (
                <span aria-hidden="true" className="block h-5 w-full bg-dossier-ink shadow-[inset_0_1px_0_rgba(234,228,215,.18)]" />
              )}
            </div>
          </div>
        ))}
        {lines.length === 0 && (
          <p className={`text-sm ${uvOn ? "text-[#EAE4D7]" : "text-dossier-ink/70"}`}>
            The manifest page is blank except for four redaction bars.
          </p>
        )}
      </div>

      <p
        role="status"
        className={`mt-4 border-l-2 border-amber-spot pl-3 text-xs leading-relaxed ${
          uvOn ? "text-[#EAE4D7]" : "text-dossier-ink/70"
        }`}
      >
        {uvOn
          ? "Ultraviolet traces surface beneath the ink. Read the carriage and time stamps in order."
          : "The redactions remain opaque. Switch on the UV lamp to inspect the invisible ink."}
      </p>
    </div>
  );
}

export function InlinePuzzleCard({ puzzle, solved = false, disabled = false, onSolve }: InlinePuzzleCardProps) {
  const [code, setCode] = useState("");
  const [breakers, setBreakers] = useState([false, false, false]);
  const [uvOn, setUvOn] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [opened, setOpened] = useState(solved);
  const requiresCode = puzzle.kind === "code_lock" || puzzle.kind === "redacted_doc";

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading || disabled) return;
    const attempt =
      puzzle.kind === "code_lock"
        ? code.trim()
        : puzzle.kind === "redacted_doc"
          ? code.trim().toUpperCase()
          : breakers.map((value) => (value ? "1" : "0")).join("");
    setLoading(true);
    setError(null);
    try {
      const result = await onSolve(attempt);
      setOpened(result.solved);
      if (!result.solved) setError(result.message);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "The mechanism did not respond.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="border border-amber-spot/60 bg-stage-surface p-5" aria-labelledby={`${puzzle.id}-title`}>
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="font-mono text-xs text-amber-spot">Interactive mechanism</p>
          <h2 id={`${puzzle.id}-title`} className="mt-1 font-serif text-2xl text-stage-chalk">
            {puzzle.title}
          </h2>
        </div>
        <span className={`border px-2 py-1 text-xs ${opened ? "border-amber-spot text-amber-spot" : "border-stage-line text-muted-chalk"}`}>
          {opened ? "Open" : "Locked"}
        </span>
      </div>
      <p className="mt-3 max-w-[66ch] text-sm leading-relaxed text-muted-chalk">{puzzle.prompt}</p>

      {opened ? (
        <p role="status" className="mt-5 border-l-2 border-amber-spot pl-3 text-sm text-stage-chalk">
          The mechanism is open. Its evidence has been added to the ledger.
        </p>
      ) : (
        <form onSubmit={handleSubmit} className="mt-5">
          {puzzle.kind === "redacted_doc" && (
            <RedactedDocumentInspector puzzle={puzzle} uvOn={uvOn} onToggleUv={() => setUvOn((value) => !value)} />
          )}

          {requiresCode ? (
            <div className={puzzle.kind === "redacted_doc" ? "mt-5" : ""}>
              <label htmlFor={`${puzzle.id}-code`} className="text-sm text-stage-chalk">
                {puzzle.kind === "redacted_doc" ? "Four-character manifest code" : "Four-digit relay code"}
              </label>
              <input
                id={`${puzzle.id}-code`}
                value={code}
                onChange={(event) =>
                  setCode(
                    puzzle.kind === "redacted_doc"
                      ? event.target.value.replace(/[^A-Za-z0-9]/g, "").slice(0, 4).toUpperCase()
                      : event.target.value.replace(/\D/g, "").slice(0, 4),
                  )
                }
                inputMode={puzzle.kind === "redacted_doc" ? "text" : "numeric"}
                pattern={puzzle.kind === "redacted_doc" ? "[A-Za-z0-9]{4}" : "[0-9]{4}"}
                maxLength={4}
                required
                autoComplete="off"
                autoCapitalize={puzzle.kind === "redacted_doc" ? "characters" : undefined}
                className="mt-2 w-44 border border-stage-line bg-stage-ink px-4 py-3 text-center font-mono text-2xl tracking-[0.35em] text-stage-chalk focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-spot"
              />
            </div>
          ) : (
            <div className="grid gap-2 sm:grid-cols-3">
              {BREAKERS.map((label, index) => (
                <button
                  key={label}
                  type="button"
                  aria-pressed={breakers[index]}
                  onClick={() =>
                    setBreakers((current) => current.map((value, itemIndex) => (itemIndex === index ? !value : value)))
                  }
                  className={`border px-3 py-3 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-spot ${
                    breakers[index]
                      ? "border-amber-spot bg-amber-spot text-stage-ink"
                      : "border-stage-line bg-stage-ink text-muted-chalk"
                  }`}
                >
                  {label} · {breakers[index] ? "On" : "Off"}
                </button>
              ))}
            </div>
          )}
          {error && <p role="alert" className="mt-3 text-sm text-crimson-seal">{error}</p>}
          <button
            type="submit"
            disabled={loading || disabled || (requiresCode && code.length !== 4)}
            className="mt-4 bg-amber-spot px-4 py-2 text-sm font-medium text-stage-ink disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stage-chalk"
          >
            {loading
              ? "Testing..."
              : puzzle.kind === "redacted_doc"
                ? "Test manifest code"
                : "Engage mechanism"}
          </button>
        </form>
      )}
    </section>
  );
}
