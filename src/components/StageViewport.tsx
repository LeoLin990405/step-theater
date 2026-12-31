import type { PublicCaseView, StageBeat } from "../lib/schema";

interface StageViewportProps {
  beat: StageBeat;
  suspects: PublicCaseView["suspects"];
  composure: Record<string, number>;
  contradictionFlash?: StageBeat["contradictionVerified"] | null;
  onDismissContradiction?: () => void;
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
}: StageViewportProps) {
  const activeSuspect = suspects.find((suspect) => suspect.id === beat.speakerId);

  return (
    <section aria-label="Stage viewport" className="border border-stage-line bg-stage-surface">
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
            <p className="font-sans text-sm font-semibold tracking-wide text-amber-spot">
              {beat.speakerName}
            </p>
            <p className="mt-2 max-w-[66ch] font-serif text-xl leading-[1.55] text-stage-chalk sm:text-2xl">
              “{beat.dialogue}”
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-3 divide-x divide-stage-line border-t border-stage-line bg-stage-ink">
        {suspects.map((suspect) => {
          const value = composure[suspect.id] ?? suspect.initialComposure;
          return (
            <div key={suspect.id} className="min-w-0 px-3 py-3 sm:px-4">
              <div className="flex items-center justify-between gap-2 text-xs text-muted-chalk">
                <span className="truncate">{suspect.name}</span>
                <span className="font-mono">{value}%</span>
              </div>
              <div className="mt-2 h-1 bg-stage-line">
                <div
                  className="h-full bg-amber-spot transition-[width] duration-500"
                  style={{ width: `${value}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
