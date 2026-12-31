"use client";

import { useState, type FormEvent } from "react";
import type { PublicCaseView } from "../lib/schema";

interface InlinePuzzleCardProps {
  puzzle: PublicCaseView["puzzle"];
  solved?: boolean;
  onSolve: (attempt: string) => Promise<{ solved: boolean; message: string }>;
}

const BREAKERS = ["Main", "Vault", "East corridor"] as const;

export function InlinePuzzleCard({ puzzle, solved = false, onSolve }: InlinePuzzleCardProps) {
  const [code, setCode] = useState("");
  const [breakers, setBreakers] = useState([false, false, false]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [opened, setOpened] = useState(solved);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const attempt = puzzle.kind === "code_lock" ? code.trim() : breakers.map((value) => (value ? "1" : "0")).join("");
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
          {puzzle.kind === "code_lock" ? (
            <div>
              <label htmlFor={`${puzzle.id}-code`} className="text-sm text-stage-chalk">
                Four-digit relay code
              </label>
              <input
                id={`${puzzle.id}-code`}
                value={code}
                onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 4))}
                inputMode="numeric"
                pattern="[0-9]{4}"
                maxLength={4}
                required
                autoComplete="off"
                className="mt-2 w-40 border border-stage-line bg-stage-ink px-4 py-3 text-center font-mono text-2xl tracking-[0.35em] text-stage-chalk focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-spot"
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
            disabled={loading || (puzzle.kind === "code_lock" && code.length !== 4)}
            className="mt-4 bg-amber-spot px-4 py-2 text-sm font-medium text-stage-ink disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stage-chalk"
          >
            {loading ? "Testing..." : "Engage mechanism"}
          </button>
        </form>
      )}
    </section>
  );
}
