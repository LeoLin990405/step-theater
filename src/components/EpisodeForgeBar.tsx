"use client";

import { useState, type FormEvent } from "react";
import type { ForgePuzzlePreference, ForgeTurnBudget } from "../lib/api-schemas";
import type { PublicCaseView } from "../lib/schema";
import { StageCurtainLoader } from "./StageCurtainLoader";

const PREMISE_SPARKS = [
  { label: "Orbital Greenhouse", premise: "A missing astronaut aboard an orbital greenhouse." },
  { label: "Night Train", premise: "A stolen masterpiece on a night train through the Alps." },
  { label: "Museum Vault", premise: "A silent auction inside a museum vault during a blackout." },
  { label: "1924 Harlem Vault", premise: "A missing jazz recording surfaces in a 1924 Harlem vault." },
  { label: "Prague Chess", premise: "A poisoned espresso during a chess tiebreak in Prague." },
  { label: "Arctic Airship", premise: "A missing compass needle exposes a mutiny aboard a 1922 Arctic airship." },
] as const;

const TURN_BUDGETS: readonly ForgeTurnBudget[] = [10, 15, 20];
const PUZZLE_PREFERENCES: ReadonlyArray<{ value: ForgePuzzlePreference; label: string }> = [
  { value: "auto", label: "Auto" },
  { value: "code_lock", label: "Code Lock" },
  { value: "switch_board", label: "Switch Board" },
  { value: "redacted_doc", label: "UV Redacted" },
];

interface ForgePayload {
  caseView: PublicCaseView;
  caseToken: string;
}

export function EpisodeForgeBar({
  onCreated,
  disabled = false,
}: {
  onCreated?: (payload: ForgePayload) => void;
  disabled?: boolean;
}) {
  const [premise, setPremise] = useState("");
  const [maxTurns, setMaxTurns] = useState<ForgeTurnBudget>(15);
  const [preferredPuzzleKind, setPreferredPuzzleKind] = useState<ForgePuzzlePreference>("auto");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (disabled || loading) return;
    const cleaned = premise.trim();
    if (cleaned.length < 10 || cleaned.length > 240) {
      setError("Use a premise between 10 and 240 characters.");
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/forge", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          premise: cleaned,
          maxTurns,
          preferredPuzzleKind,
        }),
      });
      const payload = (await response.json()) as ForgePayload & { message?: string };
      if (!response.ok) {
        throw new Error(payload.message ?? "The episode could not be forged. Try another premise.");
      }
      onCreated?.(payload);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "The episode could not be forged.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <section
      className="border border-stage-line bg-stage-surface p-5 sm:p-6"
      aria-labelledby="forge-heading"
      aria-busy={loading}
      data-forge-state={loading ? "pending" : "idle"}
    >
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 id="forge-heading" className="font-serif text-2xl text-stage-chalk">
            Stage your own mystery in one sentence
          </h2>
          <p className="mt-1 text-sm text-muted-chalk">
            Step 5 compiles the cast, clues, contradictions, and final reveal.
          </p>
        </div>
        <span className="font-mono text-xs text-muted-chalk">{premise.trim().length}/240</span>
      </div>

      <form onSubmit={handleSubmit} className="mt-5">
        <label htmlFor="premise" className="sr-only">
          Mystery premise
        </label>
        <textarea
          id="premise"
          value={premise}
          onChange={(event) => setPremise(event.target.value)}
          rows={3}
          maxLength={240}
          placeholder="A poisoned espresso during a chess tiebreak in Prague..."
          aria-describedby={error ? "forge-error" : undefined}
          className="w-full resize-y border border-stage-line bg-stage-ink px-4 py-3 text-base text-stage-chalk placeholder:text-muted-chalk/70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-spot"
        />
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="mr-1 text-sm text-muted-chalk">Sparks:</span>
          {PREMISE_SPARKS.map((spark) => (
            <button
              key={spark.label}
              type="button"
              onClick={() => {
                setPremise(spark.premise);
                setError(null);
              }}
              className="border border-stage-line px-3 py-1.5 text-sm text-stage-chalk transition-colors hover:border-amber-spot hover:text-amber-spot focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-spot"
            >
              {spark.label}
            </button>
          ))}
        </div>
        {error && (
          <p id="forge-error" role="alert" className="mt-3 text-sm text-crimson-seal">
            {error}
          </p>
        )}
        {loading && (
          <div className="mt-4">
            <StageCurtainLoader mode="forge" active />
          </div>
        )}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-4 border-t border-stage-line pt-4">
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex items-center gap-2">
              <span className="font-mono text-[11px] text-muted-chalk">Length</span>
              <div role="group" aria-label="Turn budget" className="inline-flex border border-stage-line bg-stage-ink">
                {TURN_BUDGETS.map((budget) => (
                  <button
                    key={budget}
                    type="button"
                    aria-pressed={maxTurns === budget}
                    onClick={() => setMaxTurns(budget)}
                    className={`px-2.5 py-1 font-mono text-xs focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-spot ${
                      maxTurns === budget
                        ? "bg-amber-spot/15 text-amber-spot"
                        : "text-muted-chalk hover:text-stage-chalk"
                    }`}
                  >
                    {budget}t
                  </button>
                ))}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-[11px] text-muted-chalk">Mechanism</span>
              <div role="group" aria-label="Puzzle mechanism" className="inline-flex border border-stage-line bg-stage-ink">
                {PUZZLE_PREFERENCES.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    aria-pressed={preferredPuzzleKind === option.value}
                    onClick={() => setPreferredPuzzleKind(option.value)}
                    className={`px-2.5 py-1 font-mono text-xs focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-spot ${
                      preferredPuzzleKind === option.value
                        ? "bg-amber-spot/15 text-amber-spot"
                        : "text-muted-chalk hover:text-stage-chalk"
                    }`}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
          <button
            type="submit"
            disabled={loading || disabled}
            className="bg-amber-spot px-5 py-2.5 font-medium text-stage-ink transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stage-chalk"
          >
            {loading ? "Compiling episode..." : "Forge episode"}
          </button>
        </div>
      </form>
    </section>
  );
}
