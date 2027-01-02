"use client";

import type { PublicCaseSummary } from "../lib/schema";
import type { CaseCareerStamp } from "../lib/storage";
import { PlaybillPoster } from "./PlaybillPoster";

interface TheaterMarqueeProps {
  cases: readonly PublicCaseSummary[];
  loading: boolean;
  openingId?: string | null;
  careerStamps?: Record<string, CaseCareerStamp>;
  onEnterCase: (summary: PublicCaseSummary, options?: { forceNew?: boolean }) => void;
}

function formatCareerStamp(stamp: CaseCareerStamp): { label: string; tone: string } {
  if (stamp.status === "solved") {
    return {
      label: `Solved · ${stamp.score ?? 100}/100`,
      tone: "border-amber-spot bg-amber-spot/15 text-amber-spot",
    };
  }
  if (stamp.status === "partial") {
    return {
      label: `Partial · ${stamp.score ?? 60}/100`,
      tone: "border-stage-line bg-stage-ink text-stage-chalk",
    };
  }
  if (stamp.status === "cold_case") {
    return {
      label: `Cold case · ${stamp.score ?? 0}/100`,
      tone: "border-crimson-seal/60 bg-crimson-seal/10 text-crimson-seal",
    };
  }
  return {
    label: `In progress · Turn ${String(stamp.turn).padStart(2, "0")}/${stamp.maxTurns}`,
    tone: "border-amber-spot/50 bg-stage-ink text-amber-spot",
  };
}

const ENGINEERING_PROOF = [
  "2.8s P50 live Step 5 (Jan 2027)",
  "64.1% KV cache",
  "100% strict schema",
  "5/5 forged playable",
  "0/7 red-team leaks",
  "6-engine verified",
] as const;

export function TheaterMarquee({
  cases,
  loading,
  openingId,
  careerStamps = {},
  onEnterCase,
}: TheaterMarqueeProps) {
  return (
    <>
      {loading ? (
        <div
          className="grid gap-6 md:grid-cols-2 lg:grid-cols-3"
          aria-label="Loading playbills"
          data-marquee-grid="three-column"
        >
          {[0, 1, 2].map((index) => (
            <div key={index} className="aspect-[16/10] animate-pulse border border-stage-line bg-stage-surface" />
          ))}
        </div>
      ) : (
        <section
          aria-label="Featured cases"
          className="grid gap-7 md:grid-cols-2 lg:grid-cols-3"
          data-marquee-grid="three-column"
        >
          {cases.map((summary) => {
            const stamp = careerStamps[summary.id];
            const badge = stamp ? formatCareerStamp(stamp) : null;
            return (
            <article key={summary.id} className="flex h-full flex-col border border-stage-line bg-stage-surface">
              <div className="relative">
                <PlaybillPoster
                  theme={summary.theme}
                  title={summary.title}
                  subtitle={summary.subtitle}
                  className="w-full shrink-0"
                />
                {badge && (
                  <span
                    data-career-stamp={stamp?.status}
                    className={`absolute right-3 top-3 border px-2 py-0.5 font-mono text-[10px] tracking-wide ${badge.tone}`}
                  >
                    {badge.label}
                  </span>
                )}
              </div>
              <div className="flex flex-1 flex-col border-t border-stage-line p-4 sm:p-5">
                <h2 className="font-serif text-3xl leading-tight text-stage-chalk">{summary.title}</h2>
                <p className="mt-2 text-sm text-muted-chalk">{summary.subtitle}</p>
                <p className="mb-4 mt-4 text-sm text-muted-chalk">
                  {summary.suspectCount} suspects · {summary.clueCount} clues · {summary.estimatedMinutes} min
                </p>
                <div className="mt-auto flex gap-2">
                  <button
                    type="button"
                    onClick={() => onEnterCase(summary)}
                    disabled={openingId === summary.id}
                    className="flex-1 bg-amber-spot px-4 py-3 font-medium text-stage-ink transition-opacity hover:opacity-90 disabled:cursor-wait disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stage-chalk"
                  >
                    {openingId === summary.id
                      ? "Raising the curtain..."
                      : stamp?.resumableTurn !== undefined
                        ? `Resume Stage (Turn ${String(stamp.resumableTurn).padStart(2, "0")})`
                        : stamp?.status === "in_progress"
                          ? `Resume Stage (Turn ${String(stamp.turn).padStart(2, "0")})`
                          : "Enter Stage"}
                  </button>
                  {(stamp?.resumableTurn !== undefined || stamp?.status === "in_progress") && (
                    <button
                      type="button"
                      onClick={() => onEnterCase(summary, { forceNew: true })}
                      disabled={openingId === summary.id}
                      title="Start a fresh run from Turn 00"
                      className="shrink-0 border border-stage-line px-3 py-3 text-xs font-medium text-muted-chalk hover:border-amber-spot hover:text-stage-chalk disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-spot"
                    >
                      New Run
                    </button>
                  )}
                </div>
              </div>
            </article>
            );
          })}
        </section>
      )}

      <section
        aria-label="Engineering proof"
        data-engineering-proof-strip="true"
        className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2 border-y border-stage-line bg-stage-surface/50 px-4 py-3 font-mono text-[11px] text-muted-chalk sm:px-5"
      >
        <span className="font-serif text-sm text-stage-chalk">Engineering proof</span>
        <span className="hidden h-3 w-px bg-stage-line sm:block" aria-hidden="true" />
        {ENGINEERING_PROOF.map((metric) => (
          <span key={metric} className="flex items-center gap-2">
            <span className="h-1 w-1 shrink-0 bg-amber-spot/70" aria-hidden="true" />
            {metric}
          </span>
        ))}
      </section>
    </>
  );
}
