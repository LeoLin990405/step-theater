"use client";

import { useEffect, useState } from "react";
import { FORGE_FIRST_ATTEMPT_TIMEOUT_MS } from "../lib/forge-timing";

interface StageCurtainLoaderProps {
  mode: "turn" | "forge";
  active: boolean;
}

const LOADER_PHASES = {
  turn: ["Consulting Step 5 Director", "Weighing alibis", "Running Continuity Guard"],
  forge: ["Drafting cast", "Planting clues", "Wiring contradictions", "Sealing truth ledger"],
} as const;

export function StageCurtainLoader({ mode, active }: StageCurtainLoaderProps) {
  const [phase, setPhase] = useState(0);
  const [showReroute, setShowReroute] = useState(false);
  const phases = LOADER_PHASES[mode];

  useEffect(() => {
    setShowReroute(false);
    if (!active || mode !== "forge") return;
    const timer = window.setTimeout(() => setShowReroute(true), FORGE_FIRST_ATTEMPT_TIMEOUT_MS);
    return () => window.clearTimeout(timer);
  }, [active, mode]);

  useEffect(() => {
    if (!active) {
      setPhase(0);
      return;
    }
    setPhase(0);
    const timer = window.setInterval(() => {
      setPhase((current) => Math.min(current + 1, phases.length - 1));
    }, 1500);
    return () => window.clearInterval(timer);
  }, [active, mode, phases.length]);

  if (!active) return null;

  return (
    <div
      data-curtain-loader={mode}
      data-active-phase={phase}
      role="status"
      aria-live="polite"
      aria-label={mode === "turn" ? "Turn direction progress" : "Episode forge progress"}
      className="w-full max-w-xl border border-amber-spot/45 bg-stage-surface/95 p-4 shadow-2xl sm:p-5"
    >
      <div className="flex items-center gap-3">
        <span className="curtain-mark flex h-9 w-9 shrink-0 items-center justify-center border border-amber-spot/50 bg-amber-spot/10" aria-hidden="true">
          <span className="h-4 w-1 bg-amber-spot/80" />
          <span className="h-5 w-1 bg-amber-spot/60" />
          <span className="h-4 w-1 bg-amber-spot/80" />
        </span>
        <div className="min-w-0">
          <p className="font-serif text-lg text-stage-chalk">
            {mode === "turn" ? "The director is taking the stage" : "The episode is being forged"}
          </p>
          <p className="mt-0.5 text-xs text-muted-chalk">Please keep the house lights low.</p>
        </div>
      </div>
      {mode === "forge" && (
        <p
          data-forge-reroute={showReroute ? "visible" : "pending"}
          aria-hidden={!showReroute}
          className={`mt-3 text-xs italic text-muted-chalk transition-opacity duration-500 ${
            showReroute ? "opacity-100" : "opacity-0"
          }`}
        >
          Re-routing to a faster stagehand…
        </p>
      )}
      <ol className="mt-4 space-y-2">
        {phases.map((label, index) => {
          const state = index < phase ? "complete" : index === phase ? "active" : "upcoming";
          return (
            <li
              key={label}
              data-phase-state={state}
              aria-current={index === phase ? "step" : undefined}
              className="flex items-center gap-3 text-sm"
            >
              <span
                className={`flex h-5 w-5 shrink-0 items-center justify-center border font-mono text-[10px] ${
                  state === "complete"
                    ? "border-amber-spot bg-amber-spot text-stage-ink"
                    : state === "active"
                      ? "border-amber-spot text-amber-spot"
                      : "border-stage-line text-muted-chalk"
                }`}
                aria-hidden="true"
              >
                {state === "complete" ? "✓" : index + 1}
              </span>
              <span className={state === "upcoming" ? "text-muted-chalk" : "text-stage-chalk"}>
                {label}
              </span>
            </li>
          );
        })}
      </ol>
      <div className="mt-4 h-0.5 overflow-hidden bg-stage-line" aria-hidden="true">
        <div
          className="stage-sweep h-full bg-amber-spot"
          style={{ width: `${((phase + 1) / phases.length) * 100}%` }}
        />
      </div>
    </div>
  );
}
