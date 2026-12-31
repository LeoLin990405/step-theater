"use client";

import { useEffect, useState } from "react";
import type { CaseTheme, PublicCaseView, StageBeat } from "../lib/schema";
import { SuspectPortrait } from "./SuspectPortrait";

interface StageViewportProps {
  beat: StageBeat;
  suspects: PublicCaseView["suspects"];
  composure: Record<string, number>;
  contradictionFlash?: StageBeat["contradictionVerified"] | null;
  onDismissContradiction?: () => void;
  targetSuspectId?: string;
  onSelectSuspect?: (suspectId: string) => void;
  theme?: CaseTheme;
}

const MOOD_CLASSES: Record<StageBeat["mood"], string> = {
  storm: "from-[#202A38] via-[#151B25] to-[#12151C]",
  velvet: "from-[#3A2228] via-[#1D1C26] to-[#12151C]",
  tension: "from-[#2B2A2A] via-[#191E27] to-[#12151C]",
  revelation: "from-[#4A3520] via-[#221F24] to-[#12151C]",
  verdict: "from-[#2A2330] via-[#181D26] to-[#12151C]",
};

export function StageViewport({
  beat,
  suspects,
  composure,
  contradictionFlash,
  onDismissContradiction,
  targetSuspectId,
  onSelectSuspect,
  theme,
}: StageViewportProps) {
  const activeSuspect = suspects.find((suspect) => suspect.id === beat.speakerId);
  const [dialogueRevealed, setDialogueRevealed] = useState(false);

  useEffect(() => {
    setDialogueRevealed(false);
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      setDialogueRevealed(true);
      return;
    }
    const timer = window.setTimeout(() => setDialogueRevealed(true), 1100);
    return () => window.clearTimeout(timer);
  }, [beat]);

  return (
    <section aria-label="Stage viewport" data-stage-theme={theme} className="border border-stage-line bg-stage-surface">
      {contradictionFlash && (
        <div
          key={contradictionFlash.contradictionId}
          data-contradiction-banner="true"
          role="status"
          aria-live="assertive"
          className="contradiction-flash flex items-start justify-between gap-4 border-b-2 border-crimson-seal bg-crimson-seal/15 px-4 py-3 sm:px-6"
        >
          <div>
            <span className="block font-serif text-xl text-stage-chalk">Contradiction verified</span>
            <span className="mt-1 block max-w-[66ch] text-xs leading-relaxed text-stage-chalk/85">
              {contradictionFlash.explanation}
            </span>
          </div>
          {onDismissContradiction && (
            <button
              type="button"
              onClick={onDismissContradiction}
              className="shrink-0 border border-crimson-seal px-2.5 py-1 text-xs text-stage-chalk focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-crimson-seal"
            >
              Dismiss
            </button>
          )}
        </div>
      )}
      <div
        data-mood={beat.mood}
        className={`relative isolate min-h-[240px] overflow-hidden bg-gradient-to-br p-5 sm:min-h-[280px] sm:p-6 ${MOOD_CLASSES[beat.mood]}`}
      >
        <svg
          viewBox="0 0 900 520"
          preserveAspectRatio="xMidYMid slice"
          className="absolute inset-0 -z-10 h-full w-full opacity-70"
          aria-hidden="true"
        >
          <circle cx="720" cy="90" r="220" fill="var(--amber-spot)" opacity=".07" />
          <circle cx="720" cy="90" r="150" fill="var(--amber-spot)" opacity=".05" />
          <path d="M0 430Q160 392 320 430T640 430T900 414V520H0Z" fill="var(--stage-ink)" opacity=".72" />
          {beat.mood === "storm" && (
            <g stroke="var(--muted-chalk)" strokeOpacity=".16">
              {Array.from({ length: 18 }, (_, index) => (
                <path key={index} d={`M${index * 58 - 40} 0l-28 120`} />
              ))}
            </g>
          )}
          {beat.mood === "velvet" && (
            <g fill="var(--crimson-seal)" fillOpacity=".1">
              <path d="M0 0H130C100 160 126 300 70 520H0Z" />
              <path d="M900 0H770C800 160 774 300 830 520H900Z" />
            </g>
          )}
          {beat.mood === "revelation" && (
            <g stroke="var(--amber-spot)" strokeOpacity=".28">
              <circle cx="450" cy="220" r="120" />
              <circle cx="450" cy="220" r="84" />
              <path d="M450 70V370M300 220H600" />
            </g>
          )}
          {theme === "train_noir" && (
            <g data-train-window="true" pointerEvents="none">
              <rect x="42" y="34" width="816" height="452" rx="30" fill="#0B0F16" fillOpacity=".2" stroke="var(--muted-chalk)" strokeOpacity=".22" strokeWidth="3" />
              <path d="M450 34V486M42 260H858" stroke="var(--muted-chalk)" strokeOpacity=".16" strokeWidth="3" />
              <path d="M72 76Q250 52 420 74M492 420Q690 394 826 422" fill="none" stroke="var(--stage-chalk)" strokeOpacity=".08" strokeWidth="8" strokeLinecap="round" />
              <g className="train-snow-drift" fill="var(--stage-chalk)">
                <circle cx="126" cy="92" r="2.4" opacity=".5" />
                <circle cx="208" cy="156" r="1.6" opacity=".35" />
                <circle cx="318" cy="104" r="2" opacity=".42" />
                <circle cx="536" cy="138" r="2.2" opacity=".46" />
                <circle cx="642" cy="82" r="1.5" opacity=".32" />
                <circle cx="752" cy="172" r="2.5" opacity=".5" />
                <circle cx="166" cy="342" r="1.8" opacity=".38" />
                <circle cx="286" cy="398" r="2.3" opacity=".44" />
                <circle cx="574" cy="356" r="1.7" opacity=".36" />
                <circle cx="704" cy="306" r="2.1" opacity=".4" />
              </g>
            </g>
          )}
        </svg>

        <div className="flex items-start justify-between gap-4">
          <p className="font-mono text-xs text-muted-chalk">{beat.locationLabel}</p>
          {activeSuspect && (
            <div className="w-32 border border-stage-line bg-stage-ink/70 p-2">
              <div className="flex items-center justify-between text-xs text-muted-chalk">
                <span>Composure</span>
                <span className="font-mono">{composure[activeSuspect.id] ?? activeSuspect.initialComposure}%</span>
              </div>
              <div className="mt-2 h-1 bg-stage-line">
                <div
                  className="h-full bg-amber-spot transition-[width] duration-500"
                  style={{ width: `${composure[activeSuspect.id] ?? activeSuspect.initialComposure}%` }}
                />
              </div>
            </div>
          )}
        </div>

        <div className="flex min-h-[180px] flex-col justify-end pt-8 sm:min-h-[220px]">
          <p className="max-w-[66ch] font-serif text-base italic leading-relaxed text-muted-chalk sm:text-lg">
            {beat.stageDirection}
          </p>
          <div className="mt-6 border-l-2 border-amber-spot pl-4 sm:pl-6">
            <div className="flex flex-wrap items-center gap-3">
              <p className="font-sans text-sm font-semibold tracking-wide text-amber-spot">
                {beat.speakerName}
              </p>
              {!dialogueRevealed && (
                <button
                  type="button"
                  onClick={() => setDialogueRevealed(true)}
                  className="border border-stage-line px-2 py-0.5 text-[11px] text-muted-chalk hover:text-stage-chalk focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-spot"
                >
                  Skip reveal
                </button>
              )}
            </div>
            <p
              data-dialogue-cadence={dialogueRevealed ? "complete" : "revealing"}
              className={`mt-2 max-w-[66ch] font-serif text-xl leading-[1.55] text-stage-chalk sm:text-2xl ${
                dialogueRevealed ? "" : "dialogue-cadence"
              }`}
            >
              “{beat.dialogue}”
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-3 divide-x divide-stage-line border-t border-stage-line bg-stage-ink">
        {suspects.map((suspect) => {
          const value = composure[suspect.id] ?? suspect.initialComposure;
          const targeted = targetSuspectId === suspect.id;
          return (
            <div key={suspect.id} data-suspect-card={suspect.id} className="min-w-0 p-2 sm:p-3">
              <button
                type="button"
                aria-pressed={targeted}
                aria-label={`Address ${suspect.name}`}
                onClick={() => onSelectSuspect?.(suspect.id)}
                className={`block w-full text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-spot ${
                  targeted ? "bg-amber-spot/10" : ""
                }`}
              >
                <SuspectPortrait
                  seed={suspect.portraitSeed}
                  name={suspect.name}
                  composure={value}
                  active={targeted}
                  size="sm"
                />
                <span className="mt-2 flex items-center justify-between gap-1 text-[11px] text-muted-chalk sm:text-xs">
                  <span className="truncate text-stage-chalk">{suspect.name}</span>
                  <span className="font-mono">{value}%</span>
                </span>
                <span className="mt-2 block h-1 bg-stage-line">
                  <span
                    className="block h-full bg-amber-spot transition-[width] duration-500"
                    style={{ width: `${value}%` }}
                  />
                </span>
              </button>
              <details className="group mt-2 text-[11px] text-muted-chalk">
                <summary className="cursor-pointer list-none border-b border-stage-line pb-1 hover:text-stage-chalk focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-spot">
                  Public alibi
                </summary>
                <p className="mt-2 leading-relaxed text-stage-chalk/80">{suspect.publicAlibi}</p>
              </details>
            </div>
          );
        })}
      </div>
    </section>
  );
}
