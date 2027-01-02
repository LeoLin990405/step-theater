"use client";

import { useEffect, useState } from "react";
import type { CaseTheme, PublicCaseView, StageBeat } from "../lib/schema";
import { StageBackdrop } from "./StageBackdrop";
import { SuspectPortrait } from "./SuspectPortrait";

interface StageViewportProps {
  beat: StageBeat;
  suspects: PublicCaseView["suspects"];
  composure: Record<string, number>;
  latestComposureDeltas?: Record<string, number>;
  contradictionFlash?: StageBeat["contradictionVerified"] | null;
  onDismissContradiction?: () => void;
  targetSuspectId?: string;
  onSelectSuspect?: (suspectId: string) => void;
  onOpenDossier?: (suspectId: string) => void;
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
  latestComposureDeltas = {},
  contradictionFlash,
  onDismissContradiction,
  targetSuspectId,
  onSelectSuspect,
  onOpenDossier,
  theme,
}: StageViewportProps) {
  const activeSuspect = suspects.find((suspect) => suspect.id === beat.speakerId);
  const interjectionSuspect = beat.interjection
    ? suspects.find((suspect) => suspect.id === beat.interjection?.suspectId)
    : undefined;
  const stageTheme = theme ?? "custom_noir";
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
    <section aria-label="Stage viewport" data-stage-theme={stageTheme} className="border border-stage-line bg-stage-surface">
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
        <StageBackdrop key={`${stageTheme}-${beat.mood}`} theme={stageTheme} mood={beat.mood} />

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
          {beat.interjection && interjectionSuspect && (
            <div
              data-interjection-suspect={beat.interjection.suspectId}
              className="mt-5 flex max-w-[66ch] items-start gap-3 border-l border-stage-line pl-4 sm:pl-6"
            >
              <div className="w-14 shrink-0">
                <SuspectPortrait
                  seed={interjectionSuspect.portraitSeed}
                  name={interjectionSuspect.name}
                  composure={composure[interjectionSuspect.id] ?? interjectionSuspect.initialComposure}
                  size="sm"
                />
              </div>
              <div className="min-w-0 pt-1">
                <p className="font-sans text-xs font-semibold text-muted-chalk">
                  {beat.interjection.speakerName} <span className="font-normal italic">interjects</span>
                </p>
                <p className="mt-1 font-serif text-base italic leading-relaxed text-stage-chalk/85">
                  “{beat.interjection.line}”
                </p>
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="grid grid-cols-3 divide-x divide-stage-line border-t border-stage-line bg-stage-ink">
        {suspects.map((suspect) => {
          const value = composure[suspect.id] ?? suspect.initialComposure;
          const delta = latestComposureDeltas[suspect.id] ?? 0;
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
                  <span className="flex shrink-0 items-center gap-1 font-mono">
                    {delta !== 0 && (
                      <span
                        data-composure-delta={delta}
                        className={`text-[10px] ${delta < 0 ? "text-crimson-seal" : "text-amber-spot"}`}
                      >
                        {delta > 0 ? `+${delta}` : delta}
                      </span>
                    )}
                    <span>{value}%</span>
                  </span>
                </span>
                <span className="mt-2 block h-1 bg-stage-line">
                  <span
                    className="block h-full bg-amber-spot transition-[width] duration-500"
                    style={{ width: `${value}%` }}
                  />
                </span>
              </button>
              <details className="group mt-2 text-[11px] text-muted-chalk">
                <summary
                  onClick={(event) => {
                    if (onOpenDossier) {
                      event.preventDefault();
                      onOpenDossier(suspect.id);
                    }
                  }}
                  className="cursor-pointer list-none border-b border-stage-line pb-1 hover:text-stage-chalk focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-spot"
                >
                  Public alibi
                </summary>
                <p className="mt-2 leading-relaxed text-stage-chalk/80">{suspect.publicAlibi}</p>
              </details>
              <button
                type="button"
                aria-label={`Open ${suspect.name} dossier`}
                onClick={() => onOpenDossier?.(suspect.id)}
                className="mt-2 border border-stage-line px-2 py-1 text-[11px] text-muted-chalk hover:border-amber-spot hover:text-stage-chalk focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-spot"
              >
                Dossier
              </button>
            </div>
          );
        })}
      </div>
    </section>
  );
}
